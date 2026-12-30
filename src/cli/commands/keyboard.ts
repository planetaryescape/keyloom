// `keyloom keyboard` (22, 10#commands): see what is plugged in, build a board for a keyboard keyloom has never met, and put a config on it.
// Thin: each calls one use case in src/app. Nothing here flashes, and nothing writes to a device.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import type { Command } from "commander";
import { z } from "zod";
import {
  type AddDeps, type App, type CandidateView, type DetectedKeyboard, type HandsFreeOverrides, UsageError, addKeyboard, addLocalBoardFile, detectKeyboards, previewKeyboard, previewLocalBoardFile, putConfig, searchKeyboards,
  readKeyboard, saveKeyboardRead, listKeyboardCollection, removeKeyboard, restoreKeyboard, exportBoardContribution,
} from "../../app/index.ts";
import { type Format, type Io, SCHEMA_VERSION, columns, print } from "../output.ts";
import { transferReportText } from "../transfer-text.ts";
import { configJson } from "./config.ts";
import { REVIEW_ACTIVITIES, ReviewActivitiesSchema } from "../../api/review.ts";

export type KeyboardCommandDeps = {
  io: Io;
  format: () => Format;
  quiet: () => boolean;
  withApp: <T>(fn: (app: App) => Promise<T> | T) => Promise<T>;
  handsFree?: HandsFreeOverrides;
  keyboards?: KeyboardCliDeps;
};

/** Where `keyboard` reads the firmware tree and which boards count as known; tests pass fixtures, otherwise the pinned tree on GitHub and every loaded board. */
export type KeyboardCliDeps = AddDeps;

const pct = (c: number) => `${Math.round(c * 100)}%`;

const positionText = /^(0|[1-9]\d*)$/;
const placementsSchema = z.record(z.string().regex(positionText).refine((s) => Number.isSafeInteger(Number(s))), z.number().int().nonnegative());

function parsePlacements(items: string[]): Record<string, number> {
  const entries: Array<[string, number]> = [];
  const invalid = () => new UsageError("--placements must be source=target pairs or a JSON object of nonnegative integer positions (for example 4=10)");
  for (const item of items) {
    let input: unknown;
    if (item.trimStart().startsWith("{")) {
      try {
        input = JSON.parse(item);
      } catch {
        throw invalid();
      }
    } else {
      const pairs = item.trim().split(/[,\s]+/).map((pair): [string, number] => {
        const match = /^(0|[1-9]\d*)[=:](0|[1-9]\d*)$/.exec(pair);
        if (!match) throw invalid();
        return [match[1]!, Number(match[2])];
      });
      input = Object.fromEntries(pairs);
    }
    // Zod records intentionally omit __proto__; reject it before parsing rather than accepting an empty map.
    if (typeof input === "object" && input !== null && Object.hasOwn(input, "__proto__")) throw invalid();
    const parsed = placementsSchema.safeParse(input);
    if (!parsed.success) throw invalid();
    entries.push(...Object.entries(parsed.data));
  }
  return Object.fromEntries(entries);
}

const candidateJson = (c: CandidateView) => ({ id: c.id, firmware: c.firmware, name: c.name, vendor: c.vendor, confidence: c.confidence, reasons: c.reasons, detail: c.detail });

const detectedJson = (k: DetectedKeyboard) => ({
  device: { vendor_id: k.device.vendorId, product_id: k.device.productId, product: k.device.product, maker: k.device.maker, bcd_device: k.device.bcdDevice },
  status: k.status,
  known_board: k.knownBoard,
  build_key: k.buildKey,
  candidates: k.candidates.map(candidateJson),
  ambiguous: k.ambiguous,
  next: k.next,
});

function detectedText(k: DetectedKeyboard): string {
  const d = k.device;
  const head = `${d.product || "(no product string)"}  ${d.vendorId}:${d.productId}${d.bcdDevice ? `  v${d.bcdDevice}` : ""}${d.maker ? `  ${d.maker}` : ""}`;
  if (k.status === "known") return `${head}\n  your ${k.knownBoard?.name} (${k.knownBoard?.id})${k.buildKey ? ` · build code ${k.buildKey}` : ""}`;
  if (k.status === "unknown") return `${head}\n  looks like a ZMK keyboard, but its product string names nothing in ZMK's tree\n  next: ${k.next}`;
  const list = k.candidates.map((c) => `  ${c.id}  ${c.name}  ${pct(c.confidence)}  ${c.detail}\n    ${c.reasons.join("; ")}`).join("\n");
  return `${head}\n${k.ambiguous ? "  not sure which of these it is; choose one:\n" : ""}${list}\n  next: ${k.next}`;
}

export function registerKeyboardCommands(program: Command, deps: KeyboardCommandDeps): void {
  const { io, format, quiet, withApp } = deps;
  const keyboard = program.command("keyboard").description("keyboards on USB: detect one, build a board for one keyloom has not seen, put a config on it");

  keyboard.command("read").argument("<code>", "build code from keyboard detect")
    .description("read a Keebart Corne layout from its left boot drive without flashing")
    .option("--restart", "restart the connected left half first, which pauses typing")
    .option("--save", "save the layout locally or open the same unedited copy")
    .action(async (code: string, opts: { restart?: boolean; save?: boolean }) => {
      if (format() === "ids" && !opts.save) throw new UsageError("A preview has no saved ID.");
      const result = await readKeyboard(code, opts.restart, deps.handsFree?.zmk);
      if (opts.save && result.state === "ready") {
        const saved = await withApp(app => saveKeyboardRead(app, code, result.layout));
        print(io, format(), { json: saved, ids: [saved.layoutId], table: `Saved locally as ${saved.name}. Press the left reset button once to resume typing.` });
        return;
      }
      if (format() === "ids") throw new UsageError("No layout yet. Wait for the left drive and run keyboard read again with --save.");
      const table = result.state === "ready"
        ? result.layout.layers.map(layer => layer.name).join("\n") + "\nPress the left reset button once to resume typing. Right-side colours and firmware settings are unavailable."
        : "If the KEEBART drive does not appear, double-press the left reset button. Run keyboard read again without --restart. To stop and resume typing, press the left reset button once.";
      print(io, format(), { json: result, table });
    });

  keyboard.command("list").description("your keyboard collection, including removed keyboards that can be restored")
    .action(async () => {
      const keyboards = await withApp(listKeyboardCollection);
      print(io, format(), { json: { keyboards }, rows: keyboards.map((k) => ({ schema_version: SCHEMA_VERSION, ...k })), ids: keyboards.map((k) => k.boardId),
        table: columns([["BOARD", "NAME", "STATUS", "CONFIGS"], ...keyboards.map((k) => [k.boardId, k.name, k.removedAt === null ? "in setup" : "removed", String(k.configCount)])]) });
    });
  for (const action of ["remove", "restore"] as const) {
    keyboard.command(action).argument("<board>", "board ID from keyboard list")
      .description(action === "remove" ? "stop managing a keyboard; keep every config and history; never flash" : "bring back a removed keyboard, with sync paused")
      .action(async (board: string) => {
        const result = await withApp((app) => action === "remove" ? removeKeyboard(app, board) : restoreKeyboard(app, board));
        print(io, format(), { json: { keyboard: result }, ids: [result.boardId], table: `${result.name}: ${action === "remove" ? "removed from setup; configs and history kept" : result.paused ? "in setup; syncing is paused" : "already in setup; sync settings unchanged"}. Nothing was written to the keyboard.` });
      });
  }
  keyboard.command("contribute").argument("<board>", "the board ID to package")
    .requiredOption("--out <directory>", "a new output directory; existing directories are never overwritten")
    .option("--as <maker/keyboard>", "the upstream board ID, instead of its local ID")
    .description("prepare a board-only contribution folder and modelling instructions; publishes nothing")
    .action((board: string, opts: { out: string; as?: string }) => {
      const result = exportBoardContribution(board, opts.out, opts.as);
      print(io, format(), { json: { ...result }, ids: result.files, table: `${result.directory}\nRead CONTRIBUTION.md, then run /add-keyboard in the clone. Nothing was published.` });
    });

  keyboard
    .command("detect")
    .description("the QMK and ZMK keyboards on USB, and for each the board keyloom has or the candidates it could be; reads USB only")
    .option("--search <text>", "instead of USB, list keyboards whose name contains this (for one USB could not name)")
    .action(async (opts: { search?: string }) => {
      if (opts.search !== undefined) {
        const found = searchKeyboards(opts.search);
        print(io, format(), {
          json: { search: opts.search, candidates: found.map(candidateJson) },
          ids: found.map((c) => c.id),
          table: found.length === 0 ? `nothing in the index is named like "${opts.search}"` : columns([["ID", "NAME", "FIRMWARE", "DETAIL"], ...found.map((c) => [c.id, c.name, c.firmware.toUpperCase(), c.detail])]),
        });
        return;
      }
      const found = await detectKeyboards(deps.keyboards?.boards ? { boards: deps.keyboards.boards } : {}, deps.handsFree);
      print(io, format(), {
        json: { keyboards: found.map(detectedJson) },
        rows: found.map((k) => ({ schema_version: SCHEMA_VERSION, ...detectedJson(k) })),
        ids: found.flatMap((k) => (k.candidates[0] ? [k.candidates[0].id] : [])),
        table: found.length === 0 ? "no QMK or ZMK keyboard is attached" : found.map(detectedText).join("\n\n"),
      });
    });

  keyboard
    .command("add-file")
    .description("derive and store a custom board from a local QMK info.json/keyboard.json or ZMK physical layout (.dtsi/.overlay/.keymap) file")
    .argument("<file>", "path to the local QMK JSON or ZMK devicetree file")
    .option("--name <name>", "custom display name for the board")
    .option("--home-row <n>", "which row is the home row, counting from the top row of the main block (1 is the top)")
    .option("--layout <name>", "the layout to use when the file defines several: a QMK layout macro or a ZMK layout's label")
    .option("--force", "replace an existing local board of the same ID")
    .action(async (file: string, opts: { name?: string; homeRow?: string; layout?: string; force?: boolean }) => {
      let content: string;
      try {
        content = readFileSync(file, "utf8");
      } catch (err) {
        throw new UsageError(`could not read ${file}: ${err instanceof Error ? err.message : String(err)}`);
      }
      const homeRow = opts.homeRow === undefined ? undefined : Number(opts.homeRow);
      if (homeRow !== undefined && !Number.isInteger(homeRow)) throw new UsageError(`--home-row must be a row number, got "${opts.homeRow}"`);
      const baseInput = {
        filename: basename(file),
        content,
        ...(opts.name === undefined ? {} : { name: opts.name }),
        ...(homeRow === undefined ? {} : { homeRow }),
        ...(opts.layout === undefined ? {} : { layout: opts.layout }),
      };
      const preview = previewLocalBoardFile(baseInput);
      const out = await withApp((app) => addLocalBoardFile(app, { ...baseInput, homeRow: homeRow ?? preview.guessedHomeRow, ...(opts.force ? { force: true } : {}) }));
      print(io, format(), {
        json: { added: true, board_id: out.boardId, name: out.name, firmware: preview.firmware, key_count: preview.keyCount, home_row: out.derived.homeRow, warnings: out.warnings },
        ids: [out.boardId],
        table: quiet() ? out.boardId : `added ${out.boardId} (${out.name}, ${preview.keyCount} keys, ${preview.firmware.toUpperCase()}${preview.layout === null ? "" : `, ${preview.layout}`})\nkeyloom can edit this board but can't build its firmware: the file doesn't name a firmware target. \`keyloom generate\` writes the keymap source.\nnext: open keyloom web or run \`keyloom config new --board ${out.boardId} --blank "${out.name} blank"\``,
      });
    });

  keyboard
    .command("add")
    .description("derive a board for a keyboard you have confirmed, check it as `boards check` does, and store it in your data directory")
    .requiredOption("--candidate <id>", "the keyboard, from `keyboard detect` (qmk:crkbd/rev1, zmk:corne)")
    .option("--home-row <n>", "which row is the home row, counting from the top row of the main block (1 is the top)")
    .option("--layout <name>", "QMK: the layout macro, when the keyboard has several")
    .option("--controller <id>", "ZMK: the controller board a shield runs on, such as nice_nano//zmk")
    .option("--force", "replace a board of the same id that was derived before")
    .action(async (opts: { candidate: string; homeRow?: string; layout?: string; controller?: string; force?: boolean }) => {
      const homeRow = opts.homeRow === undefined ? undefined : Number(opts.homeRow);
      if (homeRow !== undefined && !Number.isInteger(homeRow)) throw new UsageError(`--home-row must be a row number, got "${opts.homeRow}"`);
      const input = {
        candidate: opts.candidate,
        ...(homeRow === undefined ? {} : { homeRow }),
        ...(opts.layout === undefined ? {} : { layout: opts.layout }),
        ...(opts.controller === undefined ? {} : { controller: opts.controller }),
      };
      const preview = await previewKeyboard({ ...input, ...(opts.force ? { force: true } : {}) }, deps.keyboards);
      if (preview.needs.length > 0) {
        const rows = preview.rows.map((r) => `  row ${r.row}: ${r.keys} keys${r.row === preview.guessedHomeRow ? "  (keyloom's guess for the home row)" : ""}`).join("\n");
        const controllers = preview.controllers.length > 0 ? `\ncontrollers keyloom can write the flash steps for: ${preview.controllers.map((c) => c.id).join(", ")}` : "";
        const layouts = preview.needs.includes("--layout") ? `\nlayouts to choose from with --layout: ${preview.layouts.map((l) => `${l.name} (${l.keys} keys)`).join(", ")}` : "";
        print(io, format(), {
          // The drawn board is for the screens (D-336); the CLI's JSON stays what it was.
          json: { added: false, needs: preview.needs, preview: { ...preview, board: undefined, boardProblem: undefined, boardProblemCode: undefined, guessedLayout: undefined, displayName: undefined } },
          table: `${preview.candidate.name}: ${preview.keyCount} keys${preview.layout ? ` (layout ${preview.layout}${preview.needs.includes("--layout") ? ", keyloom's guess" : ""})` : ""}, main block rows from the top:\n${rows}${controllers}${layouts}`,
        });
        throw new UsageError(`${preview.candidate.name} is not stored yet. Confirm with ${preview.needs.join(" and ")}${preview.needs.includes("--home-row") ? ` (keyloom guesses ${preview.guessedHomeRow})` : ""}`);
      }
      const out = await withApp((app) => addKeyboard(app, { ...input, ...(opts.force ? { force: true } : {}) }, deps.keyboards));
      print(io, format(), {
        json: {
          added: true, board_id: out.boardId, dir: out.dir, home_row: out.derived.homeRow, thumbs: out.derived.thumbs,
          rows: out.derived.rows.map((r) => ({ name: r.name, keys: r.positions.length })), manual_flash_reason: out.derived.manualFlashReason, warnings: out.warnings,
        },
        ids: [out.boardId],
        table: quiet()
          ? out.boardId
          : [
              `${out.boardId}: stored in ${out.dir}`,
              `rows from the top: ${out.derived.rows.map((r) => `${r.name} ${r.positions.length}`).join(", ")}; thumbs: ${out.derived.thumbs.length}`,
              out.derived.manualFlashReason ? `flashing is manual: ${out.derived.manualFlashReason}` : "",
              ...out.warnings.map((w) => `warning: ${w}`),
              `check it with: keyloom boards show ${out.boardId}`,
              `put a config on it with: keyloom keyboard put <layout> --on ${out.boardId}`,
            ].filter(Boolean).join("\n"),
      });
    });

  keyboard
    .command("put")
    .description("map a layout onto a board and propose it on a new config there; nothing is applied, built or flashed")
    .argument("<layout>", "the layout (config) to copy, by ID or name")
    .requiredOption("--on <board>", "the board to put it on, such as local/corne")
    .option("--name <name>", "the new config's name (default: <layout> on <board>)")
    .option("--placements <pairs...>", "layer key placements, as source=target (e.g. 4=10 5=11)")
    .option("--layers <layers...>", "source layers to carry (default: all non-test layers)")
    .option("--activities <ids>", `remember comma-separated workload activities for the new config (${REVIEW_ACTIVITIES.join(",")}; none starts without tests)`)
    .action(async (layout: string, opts: { on: string; name?: string; placements?: string[]; layers?: string[]; activities?: string }) => {
      const parsed = opts.activities === undefined ? undefined : ReviewActivitiesSchema.safeParse(opts.activities === "none" ? [] : opts.activities.split(",").map((s) => s.trim()));
      if (parsed && !parsed.success) throw new UsageError(`invalid review activities: ${parsed.error.issues[0]?.message}`);
      const placements = opts.placements === undefined ? undefined : parsePlacements(opts.placements);
      let layers: string[] | undefined;
      if (opts.layers) {
        layers = opts.layers.flatMap((l) => l.split(/[,\s]+/)).filter(Boolean);
      }
      const out = await withApp((app) => putConfig(app, {
        from: layout,
        board: opts.on,
        ...(opts.name === undefined ? {} : { name: opts.name }),
        ...(placements === undefined ? {} : { placements }),
        ...(layers === undefined ? {} : { layers }),
        ...(parsed?.data === undefined ? {} : { reviewActivities: parsed.data }),
      }));
      print(io, format(), {
        json: {
          config: configJson(out.config),
          proposals: out.proposals.map((p) => ({ change_set_id: p.changeSetId, title: p.title, summary: p.summary, warnings: p.warnings, changed_keys: p.changedKeys })),
          placements: out.placements.map((p) => ({ layer: p.layerName, source_position: p.source, key: p.sourceName, blocked: p.blocked ?? null, candidates: p.candidates.map((c) => ({ position: c.target, place: c.name, replaces: c.replaces ?? null })) })),
          layers: out.layers.map((l) => ({ source: l.source, target: l.target, carried: l.carried, guessed: l.guessed, not_carried: l.notCarried })),
          not_carried: out.notCarried.map((n) => ({ layer: n.layerName, source_position: n.source, key: n.sourceName, why: n.why })),
          combos: out.combos,
          notes: out.notes,
        },
        ids: out.proposals.map((p) => p.changeSetId),
        table: quiet()
          ? out.config.id
          : [
              `${out.config.id}  ${out.config.name}`,
              ...out.proposals.map((p) => `proposed ${p.changeSetId}: ${p.title}\n  ${p.summary}`),
              ...transferReportText(out.report, { continues: false }),
              `review: keyloom change show ${out.proposals[0]?.changeSetId}   apply: keyloom change apply ${out.proposals[0]?.changeSetId}`,
              "nothing was applied, built or flashed",
            ].join("\n"),
      });
    });
}
