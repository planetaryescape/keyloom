import type { BoardDefinition, BoardRevision, Geometry, GeometryKey } from "../schema.ts";
import { type PhysicalLayoutNode, parsePhysicalLayout, physicalLayouts } from "../zmk-geometry.ts";
import { DeriveError, type DerivedBoard, inferDerivedDisplay, resolveHands } from "./build-board.ts";
import { deriveFingers, deriveMirror, deriveRowGroups, guessHomeRow, rowNames } from "./heuristics.ts";
import { PINNED_SOURCES, QMK_IMAGE, ZMK_IMAGE } from "./pins.ts";
import { type Json, defaultLayout, resolveQmk, toGeometryKeys } from "./qmk-info.ts";

export type LocalFileKind = "qmk" | "zmk";

export type ParsedLocalBoardFile = {
  firmware: LocalFileKind;
  name: string;
  vendor: string;
  keys: GeometryKey[];
  layoutName: string | null;
  layouts: Array<{ name: string; keys: number }>;
  vid?: string;
  pid?: string;
};

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "custom-keyboard";

const stemOf = (filename: string): string => {
  const base = filename.split(/[\\/]/).at(-1) ?? filename;
  const cleaned = base.replace(/\.(info\.json|keyboard\.json|json|dtsi|dts|overlay|keymap)$/i, "");
  return cleaned === "" || cleaned === "info" || cleaned === "keyboard" ? "Custom Keyboard" : cleaned.replace(/[-_]+/g, " ");
};

const largestLayout = (layouts: Readonly<Record<string, unknown[]>>): string | undefined =>
  Object.entries(layouts).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0]?.[0];

const noSuchLayout = (name: string, layouts: ReadonlyArray<{ name: string; keys: number }>): DeriveError =>
  new DeriveError("layout_macro_missing", `This file has no layout "${name}". It has ${layouts.map((l) => `${l.name} (${l.keys} keys)`).join(", ")}.`);

export function parseLocalBoardFile(filename: string, text: string, opts: { name?: string; layout?: string } = {}): ParsedLocalBoardFile {
  const trimmed = text.trim();
  if (trimmed === "") {
    throw new DeriveError("layout_macro_missing", "The uploaded layout file is empty.");
  }
  const looksJson = filename.toLowerCase().endsWith(".json") || trimmed.startsWith("{");
  if (looksJson) {
    let raw: unknown;
    try {
      raw = JSON.parse(trimmed);
    } catch {
      throw new DeriveError("layout_macro_missing", "Could not parse this JSON file as a QMK info.json or keyboard.json.");
    }
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      throw new DeriveError("layout_macro_missing", "QMK info.json must be a JSON object with a layouts map.");
    }
    const resolved = resolveQmk([raw as Json]);
    const counts = Object.fromEntries(Object.entries(resolved.layouts).map(([k, v]) => [k, v.length]));
    const layouts = Object.entries(counts)
      .map(([name, keys]) => ({ name, keys }))
      .sort((a, b) => b.keys - a.keys || a.name.localeCompare(b.name));
    if (layouts.length === 0) {
      throw new DeriveError("layout_macro_missing", "No QMK layouts with key coordinates were found in this JSON file.");
    }
    const chosen = opts.layout === undefined
      ? (defaultLayout(counts, resolved.aliases) ?? largestLayout(resolved.layouts))
      : (resolved.aliases[opts.layout] ?? opts.layout);
    if (chosen === undefined || !resolved.layouts[chosen]) throw noSuchLayout(opts.layout ?? "", layouts);
    const keys = toGeometryKeys(resolved.layouts[chosen]);
    if (keys.length === 0) {
      throw new DeriveError("layout_macro_missing", `Layout "${chosen}" has no keys.`);
    }
    return {
      firmware: "qmk",
      name: (opts.name?.trim() || resolved.name?.trim() || stemOf(filename)),
      vendor: resolved.maker?.trim() || "Custom",
      keys,
      layoutName: chosen,
      layouts,
      ...(resolved.vid ? { vid: resolved.vid } : {}),
      ...(resolved.pid ? { pid: resolved.pid } : {}),
    };
  }

  let nodes: PhysicalLayoutNode[];
  try {
    nodes = physicalLayouts(trimmed);
    if (nodes.length === 0) nodes = [{ name: "layout", displayName: undefined, keys: parsePhysicalLayout(trimmed) }];
  } catch (err) {
    throw new DeriveError("layout_macro_missing", `Could not read ZMK physical layout keys (<&key_physical_attrs ...>): ${err instanceof Error ? err.message : String(err)}`);
  }
  const layouts = nodes
    .map((node) => ({ name: node.name, keys: node.keys.length }))
    .sort((a, b) => b.keys - a.keys || a.name.localeCompare(b.name));
  const wanted = opts.layout ?? layouts[0]?.name;
  const chosen = nodes.find((node) => node.name === wanted) ?? nodes.find((node) => node.displayName === wanted);
  if (chosen === undefined) throw noSuchLayout(wanted ?? "", layouts);
  return {
    firmware: "zmk",
    name: (opts.name?.trim() || (nodes.length === 1 ? chosen.displayName : undefined) || stemOf(filename)),
    vendor: "Custom",
    keys: chosen.keys,
    layoutName: nodes.length === 1 ? null : chosen.name,
    layouts,
  };
}

export type LocalBoardFileInput = {
  filename: string;
  content: string;
  name?: string;
  homeRow?: number;
  layout?: string;
};

export type DerivedLocalBoard = DerivedBoard & {
  firmware: LocalFileKind;
  layoutName: string | null;
  layouts: Array<{ name: string; keys: number }>;
};

export function deriveBoardFromLocalFile(input: LocalBoardFileInput): DerivedLocalBoard {
  const parsed = parseLocalBoardFile(input.filename, input.content, {
    ...(input.name === undefined ? {} : { name: input.name }),
    ...(input.layout === undefined ? {} : { layout: input.layout }),
  });
  const keys = parsed.keys;
  const hands = resolveHands(keys);
  const found = deriveFingers(keys, hands);
  const groups = deriveRowGroups(keys, found);
  if (groups.length === 0) {
    throw new DeriveError("home_row_out_of_range", `keyloom needs a column of at least three keys to work out which finger presses what, and this ${keys.length}-key layout has none, so it can't add this board yet.`);
  }
  const guessedHomeRow = guessHomeRow(groups.length);
  const homeRow = input.homeRow ?? guessedHomeRow;
  if (homeRow < 1 || homeRow > groups.length) {
    throw new DeriveError("home_row_out_of_range", `home row ${homeRow} isn't one of this board's ${groups.length} rows; count from the top row, 1 to ${groups.length}`);
  }
  const names = rowNames(groups.length, homeRow);
  const rowOf = new Map(groups.flatMap((g, i) => g.map((p) => [p, names[i] as string] as const)));
  const rows: Record<string, number[]> = Object.fromEntries(groups.map((g, i) => [names[i] as string, g]));
  if (found.thumbs.length > 0) rows.thumb = found.thumbs;

  const boardSlug = slug(parsed.name);
  const boardId = `local/${boardSlug}`;
  const display = inferDerivedDisplay(keys, hands);

  const revision: BoardRevision = parsed.firmware === "qmk"
    ? {
        id: "default",
        source: { repo: PINNED_SOURCES.qmk.repo, ref: "master", sha: PINNED_SOURCES.qmk.sha },
        qmkTarget: boardId,
        layoutOnly: true,
        build: {
          kind: "qmk-docker",
          image: QMK_IMAGE,
          layoutMacro: parsed.layoutName ?? "LAYOUT",
          keymapsDir: `keyboards/${boardId}/keymaps`,
          submodules: ["lib/chibios", "lib/lufa"],
          artifact: "uf2",
        },
        flash: {
          kind: "manual",
          instructions: `This board was added from ${input.filename}. Export or copy the generated keymap into your QMK repository to compile and flash.`,
        },
        detect: parsed.pid ? { usbProductId: parsed.pid, ...(parsed.vid ? { usbVendorId: parsed.vid } : {}) } : null,
      }
    : {
        id: "default",
        source: { repo: PINNED_SOURCES.zmk.repo, ref: "main", sha: PINNED_SOURCES.zmk.sha },
        layoutOnly: true,
        build: {
          kind: "zmk-west-docker",
          image: ZMK_IMAGE,
          board: "nice_nano//zmk",
          keymapName: boardSlug.replaceAll("-", "_"),
          physicalLayout: input.filename,
          targets: [{ id: "default", shield: boardSlug.replaceAll("-", "_") }],
        },
        flash: {
          kind: "uf2-drives",
          steps: [{
            volume: "NICENANO",
            label: "keyboard",
            target: "default",
            enter: `This board was added from ${input.filename}. Put the controller into its UF2 boot drive and copy the firmware built from your zmk-config repository.`,
          }],
        },
        detect: null,
      };

  const definition: BoardDefinition = {
    schemaVersion: 1,
    id: boardId,
    name: parsed.name,
    vendor: parsed.vendor,
    firmware: parsed.firmware,
    keyCount: keys.length,
    revisions: [revision],
    hands,
    fingers: found.fingers,
    rows,
    mirror: deriveMirror(keys, hands, found.fingers, rowOf),
    importers: [parsed.firmware === "qmk" ? "qmk-keymap" : "zmk-keymap"],
    ...(display === undefined ? {} : { display }),
  };

  const geometry: Geometry = {
    schemaVersion: 1,
    source: {
      repo: revision.source.repo,
      sha: revision.source.sha,
      path: input.filename,
    },
    keys,
  };

  return {
    definition,
    geometry,
    firmware: parsed.firmware,
    layoutName: parsed.layoutName,
    layouts: parsed.layouts,
    summary: {
      rows: groups.map((positions, i) => ({ name: names[i] as string, positions })),
      thumbs: found.thumbs,
      homeRow,
      guessedHomeRow,
      manualFlashReason: "It was added from a layout file, which doesn't name its firmware target. You can edit it here, then build the keymap in your own QMK or ZMK repository.",
    },
  };
}
