// `keyloom keyboard add` (22#building-the-board-definition, #storing-the-derived-board): derives a board definition for a keyboard the
// person confirmed, checks it exactly as `keyloom boards check` checks a contributed one, and stores it in the data directory where
// every command finds it beside the shipped boards. Nothing here touches a device.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type DerivedBoard, DeriveError, type DeriveErrorCode, deriveBoard, localBoardId, previewRows } from "../boards/derive/build-board.ts";
import { type LocalBoardFileInput, deriveBoardFromLocalFile } from "../boards/derive/local-file.ts";
import type { Candidate } from "../boards/derive/detect.ts";
import { zmkBootVolume } from "../boards/derive/flash-recipe.ts";
import { keyboardIndex } from "../boards/derive/keyboard-index.ts";
import { PINNED_SOURCES } from "../boards/derive/pins.ts";
import { type Json, defaultLayout, infoChainPaths, layoutSource, toGeometryKeys } from "../boards/derive/qmk-info.ts";
import { boardForCandidate } from "../boards/derive/known.ts";
import { checkBoardDir } from "../boards/check.ts";
import { type GeometryOptions, GeometryError, type TextFetcher, defaultFetcher, fetchPinned } from "../boards/geometry.ts";
import type { Board } from "../boards/load.ts";
import { listBoards, setUserBoards } from "../boards/registry.ts";
import type { BoardDefinition, GeometryKey } from "../boards/schema.ts";
import { readUserBoards, userBoardDir, writeUserBoard } from "../boards/user-boards.ts";
import { parsePhysicalLayout } from "../boards/zmk-geometry.ts";
import { listLayoutRows } from "../persistence/layouts.ts";
import { cacheDir } from "../persistence/paths.ts";
import type { App } from "./context.ts";
import { UsageError } from "./errors.ts";
import { displayNameFor, findCandidate } from "./keyboard-detect.ts";

/**
 * A keyboard keyloom can't add, with a code a screen turns into its own words (R5-06): the derive codes; `no_key_positions` when the
 * firmware's tree gives no key positions keyloom can read; `layout_unreadable` when its layout file can't be read as one (R6-14), both
 * answered with the contribution guide; `firmware_unreachable` when GitHub didn't give the file, which a Try again can fix; and
 * `board_known` when keyloom already has the board, named by `board`, which the page offers to put a config on (R6-07); and
 * `board_check_failed` when the derived board fails the check every contributed board passes, which the same input fails again (R7-11).
 * The message is the CLI's. Exit 2 like any usage error.
 */
export type KeyboardAddCode = DeriveErrorCode | "no_key_positions" | "layout_unreadable" | "firmware_unreachable" | "board_known" | "board_check_failed";
export class KeyboardAddError extends UsageError {
  override name = "KeyboardAddError";
  /** `boardName`: keyloom's own name for `board`, which the page names it by, not the search result's (#299 review). */
  constructor(readonly code: KeyboardAddCode, message: string, readonly board?: string, readonly boardName?: string) {
    super(message);
  }
}

export type AddDeps = GeometryOptions & {
  /** The boards that count as already known; defaults to every board keyloom has loaded. */
  boards?: Board[];
};

export type AddInput = {
  candidate: string;
  /** 1-based from the top row of the main block. */
  homeRow?: number;
  /** QMK: the layout macro, when the keyboard has several. */
  layout?: string;
  /** ZMK: the controller board a shield runs on. */
  controller?: string;
  /** Replace a derived board of the same id. */
  force?: boolean;
};

export type KeyboardPreview = {
  candidate: { id: string; name: string; firmware: "qmk" | "zmk" };
  keyCount: number;
  /** Row lengths from the top, and the row keyloom would guess is the home row. */
  rows: Array<{ row: number; keys: number }>;
  guessedHomeRow: number;
  layout: string | null;
  /** QMK: every layout macro the keyboard has, when it has more than one, so the person can pick theirs; empty otherwise. */
  layouts: Array<{ name: string; keys: number }>;
  /** QMK with several layouts and no default: the one keyloom guesses, kept after the person picks another so the page can still mark it. */
  guessedLayout: string | null;
  /** What is still needed before the board can be written, as the flags that give it. */
  needs: string[];
  /** ZMK: the controllers that provide what the shield requires and whose boot drive keyloom knows. */
  controllers: Array<{ id: string; name: string }>;
  /**
   * The board as it would be added, derived but not stored (D-336), so a screen can draw it with its hands and fingers before the person
   * confirms: from the home row given, or keyloom's guess, and the controller given, or the first that fits. Null, with `boardProblem`,
   * when the layout can't be split into hands.
   */
  board: PreviewBoard | null;
  boardProblem: string | null;
  /** Why the board can't be drawn, for a screen to say without flags (R5-06); null with `boardProblem`. */
  boardProblemCode: DeriveErrorCode | null;
  /** The name to show: "Corne (new)" when a board keyloom already has is called the same (D-336). */
  displayName: string;
};


export type PreviewBoard = {
  name: string;
  keys: GeometryKey[];
  display?: BoardDefinition["display"];
  hands: { left: number[]; right: number[] };
  fingers: Record<string, string>;
  thumbs: number[];
  rows: Array<{ name: string; positions: number[] }>;
  homeRow: number;
  /** How the first flash goes: a recipe keyloom runs once the person starts it, or "manual" with the reason. */
  flash: { kind: string; manualReason: string | null; steps: string[] };
  /** The controller the drawing assumed when none was given; null when one was given or none is needed. */
  assumedController: string | null;
};

function controllersFor(c: Candidate): Array<{ id: string; name: string }> {
  const requires = c.entry.kind === "zmk" ? (c.entry.zmk.requires ?? []) : [];
  if (requires.length === 0) return [];
  return keyboardIndex().controllers.filter((k) => zmkBootVolume(k.id) !== undefined && requires.every((r) => k.exposes.includes(r))).map((k) => ({ id: k.id, name: k.name }));
}

function resolveCandidate(id: string): Candidate {
  const c = findCandidate(id);
  if (!c) throw new UsageError(`no keyboard "${id}" in the index. Candidates look like qmk:crkbd/rev1 or zmk:corne; \`keyloom keyboard detect\` lists the ones for what is attached, and \`--search <name>\` finds others`);
  return c;
}

const isMissing = (err: unknown): boolean => err instanceof GeometryError && /returned 404/.test(err.message);

/** A QMK info.json: `null`, a list or a bare value parses as JSON but isn't one, and `layoutSource` reads `.layouts` from each file. */
function qmkInfo(text: string): Json {
  const value: unknown = JSON.parse(text);
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new SyntaxError("not a JSON object");
  // SAFETY: Json is QMK's info.json as read; layoutSource checks its layouts with a schema before any key is used.
  return value as Json;
}

/**
 * A file from the pinned tree. A 404 is passed on, because the QMK chain looks for files that may not exist. Any other failure is GitHub
 * not answering, which a later try can fix (R6-14); the cache path is for the CLI, and the page names no path. `read` is how the caller
 * parses the file: a cached copy it can't parse is downloaded again, and a download it can't parse isn't cached, so the caller's parse
 * says `layout_unreadable` for this answer only.
 */
async function pinnedFile(c: Candidate, source: { repo: string; sha: string }, path: string, fetchText: TextFetcher, dir: string | undefined, read: (text: string) => unknown): Promise<string> {
  const readable = (text: string): boolean => {
    try {
      read(text);
      return true;
    } catch {
      return false;
    }
  };
  try {
    return await fetchPinned({ source: { ...source, ref: "pinned" } }, path, fetchText, dir, readable);
  } catch (err) {
    if (isMissing(err)) throw err;
    throw new KeyboardAddError("firmware_unreachable", `couldn't read ${c.name}'s layout from the pinned firmware tree: ${err instanceof Error ? err.message : String(err)}. keyloom reads it from GitHub the first time and keeps it in ${cacheDir()}`);
  }
}

/** Text from the firmware tree that isn't the layout keyloom expects: no Try again reads it differently (R6-14). */
function parsed<T>(c: Candidate, path: string, read: () => T): T {
  try {
    return read();
  } catch (err) {
    throw new KeyboardAddError("layout_unreadable", `keyloom can't read ${c.name}'s layout file ${path} at the pinned firmware tree: ${err instanceof Error ? err.message : String(err)}`);
  }
}

type Source = { geometry: { keys: GeometryKey[]; path: string }; layout: string | null; layoutGuessed: boolean };

/** The guess for a QMK keyboard with several layouts and no default (a third of QMK's): the one with most keys, which has every switch. */
const guessLayout = (layouts: Readonly<Record<string, number>>): string | undefined =>
  Object.entries(layouts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];

/** The pinned firmware tree's geometry for a candidate. This is the only network read: one to five small files, cached by SHA. */
/** `guess`: a preview draws a keyboard with several layouts and no default on keyloom's guess, and lists the layouts to pick from. */
async function readGeometry(c: Candidate, input: Pick<AddInput, "layout">, opts: GeometryOptions, guess = false): Promise<Source> {
  const fetchText = opts.fetchText ?? defaultFetcher;
  try {
    if (c.entry.kind === "qmk") {
      const e = c.entry.qmk;
      const known = input.layout === undefined ? defaultLayout(e.layouts, e.aliases) : (e.aliases?.[input.layout] ?? input.layout);
      const layoutGuessed = known === undefined && guess;
      const layout = layoutGuessed ? guessLayout(e.layouts) : known;
      if (layout === undefined || e.layouts[layout] === undefined) {
        const choices = Object.entries(e.layouts).map(([n, k]) => `${n} (${k} keys)`).join(", ");
        throw new UsageError(input.layout === undefined ? `${e.name} has several layouts and none is the default; choose one with --layout: ${choices}` : `${e.name} has no layout "${input.layout}"; it has ${choices}`);
      }
      const files: Array<{ path: string; info: Json }> = [];
      for (const path of infoChainPaths(e.target)) {
        try {
          const text = await pinnedFile(c, PINNED_SOURCES.qmk, path, fetchText, opts.cacheDir, qmkInfo);
          files.push({ path, info: parsed(c, path, () => qmkInfo(text)) });
        } catch (err) {
          if (!isMissing(err)) throw err;
        }
      }
      let found = layoutSource(files, layout);
      if (!found) {
        for (const communityDir of ["layouts/community", "layouts/default"]) {
          const path = `${communityDir}/${layout}/info.json`;
          try {
            const text = await pinnedFile(c, PINNED_SOURCES.qmk, path, fetchText, opts.cacheDir, qmkInfo);
            const communityInfo = parsed(c, path, () => qmkInfo(text));
            files.push({ path, info: communityInfo });
            found = layoutSource(files, layout);
            if (found) break;
          } catch (err) {
            if (!isMissing(err)) throw err;
          }
        }
      }
      if (!found) throw new KeyboardAddError("no_key_positions", `QMK's tree has no layout ${layout} for ${e.target} at ${PINNED_SOURCES.qmk.sha.slice(0, 9)}`);
      const qmkFound = found;
      return { geometry: { keys: parsed(c, qmkFound.path, () => toGeometryKeys(qmkFound.keys)), path: qmkFound.path }, layout, layoutGuessed };
    }
    const z = c.entry.zmk;
    if (z.layout === undefined) {
      throw new KeyboardAddError("no_key_positions", `ZMK's tree gives ${z.name} no physical layout with key positions that keyloom can read (29 of its shields have one). Contribute the board by hand: docs/blueprint/04-boards-and-contributions.md`);
    }
    const zLayout = z.layout;
    const text = await pinnedFile(c, PINNED_SOURCES.zmk, zLayout.file, fetchText, opts.cacheDir, (t) => parsePhysicalLayout(t, zLayout.label));
    return { geometry: { keys: parsed(c, zLayout.file, () => parsePhysicalLayout(text, zLayout.label)), path: `${zLayout.file}#${zLayout.label}` }, layout: null, layoutGuessed: false };
  } catch (err) {
    // A file the index names that isn't at the pinned commit: the index is wrong, so a Try again gets the same 404 (R6-14).
    if (err instanceof GeometryError) throw new KeyboardAddError("layout_unreadable", `couldn't read ${c.name}'s layout from the pinned firmware tree: ${err.message}`);
    throw err;
  }
}

/** What `keyboard add` needs from the person, and what it found; writes nothing. */
/** `force` previews a board derived before for deriving it again, as `keyboard add --force` does. */
export async function previewKeyboard(input: AddInput, opts: AddDeps = {}): Promise<KeyboardPreview> {
  const c = resolveCandidate(input.candidate);
  // Said before anything is read, so a keyboard keyloom has is never drawn as new and then refused at Add (R6-07).
  refuseKnown(c, input, opts);
  const { geometry, layout, layoutGuessed } = await readGeometry(c, input, { cacheDir: cacheDirFor(opts), ...opts }, true);
  const { rows, guessedHomeRow } = previewRows(geometry.keys);
  const needs: string[] = [];
  if (input.homeRow === undefined) needs.push("--home-row");
  if (layoutGuessed) needs.push("--layout");
  const layouts = c.entry.kind === "qmk" ? Object.entries(c.entry.qmk.layouts).map(([name, keys]) => ({ name, keys })) : [];
  const guessedLayout = c.entry.kind === "qmk" && defaultLayout(c.entry.qmk.layouts, c.entry.qmk.aliases) === undefined ? (guessLayout(c.entry.qmk.layouts) ?? null) : null;
  if (c.entry.kind === "zmk" && (c.entry.zmk.requires?.length ?? 0) > 0 && input.controller === undefined) needs.push("--controller");
  const controllers = controllersFor(c);
  const assumed = input.controller === undefined && controllers.length > 0 ? (controllers[0] as { id: string }).id : null;
  let board: PreviewBoard | null = null;
  let boardProblem: string | null = null;
  let boardProblemCode: DeriveErrorCode | null = null;
  try {
    const derived = deriveBoard({
      candidate: c, geometry, homeRow: input.homeRow ?? guessedHomeRow,
      ...(layout === null ? {} : { layout }),
      ...(input.controller !== undefined ? { controller: input.controller } : assumed !== null ? { controller: assumed } : {}),
    });
    const rev = derived.definition.revisions[0];
    const flash = rev?.flash;
    board = {
      name: derived.definition.name, keys: geometry.keys, display: derived.definition.display, hands: derived.definition.hands, fingers: derived.definition.fingers,
      thumbs: derived.summary.thumbs, rows: derived.summary.rows, homeRow: derived.summary.homeRow,
      flash: { kind: flash?.kind ?? "manual", manualReason: derived.summary.manualFlashReason, steps: flash?.kind === "uf2-drives" ? flash.steps.map((st) => st.enter) : flash?.kind === "dfu-tool" ? [flash.enter] : [] },
      assumedController: assumed,
    };
  } catch (err) {
    if (!(err instanceof DeriveError)) throw err;
    boardProblem = err.message;
    boardProblemCode = err.code;
  }
  return {
    candidate: { id: c.id, name: c.name, firmware: c.firmware }, keyCount: geometry.keys.length,
    rows: rows.map((r, i) => ({ row: i + 1, keys: r.length })), guessedHomeRow, layout, layouts: layouts.length > 1 ? layouts : [], guessedLayout, needs, controllers, board, boardProblem, boardProblemCode,
    displayName: displayNameFor(c, (opts.boards ?? listBoards()).map((b) => b.definition)),
  };
}

/** A board keyloom already has is put a config on, not added again; only a board derived before can be derived again, with force. */
function refuseKnown(c: Candidate, input: Pick<AddInput, "force">, opts: AddDeps): void {
  const known = boardForCandidate((opts.boards ?? listBoards()).map((b) => b.definition), c);
  if (known === undefined || (input.force === true && known.id === localBoardId(c))) return;
  throw new KeyboardAddError("board_known", `${c.name} is already a board: ${known.id}${known.id.startsWith("local/") ? ` (derived earlier; pass --force to derive it again)` : ""}. Put a config on it with \`keyloom keyboard put <layout> --on ${known.id}\``, known.id, known.name);
}

const cacheDirFor = (opts: GeometryOptions): string => opts.cacheDir ?? join(cacheDir(), "geometry");

export type AddOutcome = {
  boardId: string;
  name: string;
  displayName: string;
  dir: string;
  derived: DerivedBoard["summary"];
  /** Warnings from the check; errors would have stopped the write. */
  warnings: string[];
};

export async function addKeyboard(app: App, input: AddInput, opts: AddDeps = {}): Promise<AddOutcome> {
  const c = resolveCandidate(input.candidate);
  refuseKnown(c, input, opts);
  const providers = controllersFor(c);
  if (input.controller !== undefined && providers.length > 0 && !providers.some((p) => p.id === input.controller)) {
    throw new UsageError(`${input.controller} doesn't provide what ${c.name} needs, or keyloom doesn't know its boot drive. Controllers that do: ${providers.map((p) => p.id).join(", ")}`);
  }
  const geometryOpts = { ...opts, cacheDir: cacheDirFor(opts) };
  const { geometry, layout } = await readGeometry(c, input, geometryOpts);
  if (input.homeRow === undefined) throw new UsageError("say which row is the home row with --home-row <n>, counting from the top row of the main block (1 is the top)");
  let derived: DerivedBoard;
  try {
    derived = deriveBoard({
      candidate: c, geometry, homeRow: input.homeRow,
      ...(layout === null ? {} : { layout }),
      ...(input.controller === undefined ? {} : { controller: input.controller }),
    });
  } catch (err) {
    if (err instanceof DeriveError) throw new KeyboardAddError(err.code, err.message);
    throw err;
  }

  // The same check a contributed board gets, run on a copy first so a definition that fails it is never stored.
  const staging = await mkdtemp(join(tmpdir(), "keyloom-derive-"));
  try {
    const dir = writeUserBoard(staging, derived);
    const result = await checkBoardDir(dir, geometryOpts);
    // The check reads the same pinned files from the cache readGeometry just filled, so the same input fails it again: a code the page
    // answers with the contribution guide, not Add again (R7-11).
    if (!result.ok) {
      throw new KeyboardAddError("board_check_failed", `the derived ${c.name} board fails \`keyloom boards check\`: ${result.issues.filter((i) => i.level === "error").map((i) => i.message).join("; ")}`);
    }
    const existing = userBoardDir(app.dataDir, derived.definition.id);
    if (input.force !== true && (await Bun.file(join(existing, "board.json")).exists())) {
      throw new UsageError(`${derived.definition.id} is already stored at ${existing}; pass --force to replace it`);
    }
    const stored = writeUserBoard(app.dataDir, derived);
    setUserBoards(readUserBoards(app.dataDir).boards);
    return {
      boardId: derived.definition.id, name: derived.definition.name, displayName: displayNameFor(c, (opts.boards ?? listBoards()).map((b) => b.definition)), dir: stored, derived: derived.summary,
      warnings: result.issues.filter((i) => i.level === "warning").map((i) => i.message),
    };
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export type { LocalBoardFileInput };

export type LocalFilePreview = {
  firmware: "qmk" | "zmk";
  name: string;
  boardId: string;
  keyCount: number;
  rows: Array<{ row: number; keys: number }>;
  guessedHomeRow: number;
  layout: string | null;
  layouts: Array<{ name: string; keys: number }>;
  board: PreviewBoard;
};

export function previewLocalBoardFile(input: LocalBoardFileInput): LocalFilePreview {
  let derived;
  try {
    derived = deriveBoardFromLocalFile(input);
  } catch (err) {
    if (err instanceof DeriveError) throw new KeyboardAddError(err.code, err.message);
    throw err;
  }
  return {
    firmware: derived.firmware,
    name: derived.definition.name,
    boardId: derived.definition.id,
    keyCount: derived.geometry.keys.length,
    rows: derived.summary.rows.map((r, i) => ({ row: i + 1, keys: r.positions.length })),
    guessedHomeRow: derived.summary.guessedHomeRow,
    layout: derived.layoutName,
    layouts: derived.layouts.length > 1 ? derived.layouts : [],
    board: {
      name: derived.definition.name,
      keys: derived.geometry.keys,
      hands: derived.definition.hands,
      fingers: derived.definition.fingers,
      thumbs: derived.summary.thumbs,
      rows: derived.summary.rows,
      homeRow: derived.summary.homeRow,
      flash: { kind: "manual", manualReason: derived.summary.manualFlashReason, steps: [] },
      assumedController: null,
    },
  };
}

export async function addLocalBoardFile(app: App, input: LocalBoardFileInput & { force?: boolean }): Promise<AddOutcome> {
  let derived;
  try {
    derived = deriveBoardFromLocalFile(input);
  } catch (err) {
    if (err instanceof DeriveError) throw new KeyboardAddError(err.code, err.message);
    throw err;
  }
  const staging = await mkdtemp(join(tmpdir(), "keyloom-local-board-"));
  try {
    const dir = writeUserBoard(staging, derived);
    const result = await checkBoardDir(dir, { offline: true });
    if (!result.ok) {
      throw new KeyboardAddError("board_check_failed", `the custom ${derived.definition.name} board fails \`keyloom boards check\`: ${result.issues.filter((i) => i.level === "error").map((i) => i.message).join("; ")}`);
    }
    const existing = userBoardDir(app.dataDir, derived.definition.id);
    if (input.force !== true && (await Bun.file(join(existing, "board.json")).exists())) {
      throw new KeyboardAddError("board_known", `${derived.definition.name} is already stored as ${derived.definition.id}. Pass --force to replace it.`, derived.definition.id, derived.definition.name);
    }
    const known = listBoards().find((board) => board.definition.id === derived.definition.id)?.definition;
    const configs = listLayoutRows(app.db).filter((row) => row.boardId === derived.definition.id).length;
    if (known !== undefined && configs > 0 && (known.keyCount !== derived.definition.keyCount || known.firmware !== derived.definition.firmware)) {
      throw new KeyboardAddError("board_check_failed", `${known.name} has ${configs} saved config${configs === 1 ? "" : "s"} for its ${known.keyCount} ${known.firmware.toUpperCase()} keys, and this file has ${derived.definition.keyCount} ${derived.definition.firmware.toUpperCase()} keys. Give this keyboard another name, so those configs keep working.`);
    }
    const stored = writeUserBoard(app.dataDir, derived);
    setUserBoards(readUserBoards(app.dataDir).boards);
    return {
      boardId: derived.definition.id,
      name: derived.definition.name,
      displayName: derived.definition.name,
      dir: stored,
      derived: derived.summary,
      warnings: result.issues.filter((i) => i.level === "warning").map((i) => i.message),
    };
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
