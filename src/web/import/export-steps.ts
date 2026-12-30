import type { BoardChoice } from "../../api/http.ts";
import type { ReviewActivity } from "../../api/review.ts";

export type ExportGuide = {
  tool: string; steps: string; accepts: string; extensions: readonly string[];
  /** The editor the steps start in, linked so the person can open it from the card (R1-24). */
  link?: { label: string; href: string };
  /** The file is in a fixed place on this Mac that a file picker hides, so the card can read it with a button (R1-24). */
  readFromMac?: boolean;
};

// Which file each importer reads and where it comes from. The importers' ids are the boards' own (boards/*/board.json),
// so a new board with a known importer needs no change here. Steps that name a board's own file are a function of the board.
const GUIDES: Record<string, Omit<ExportGuide, "steps"> & { steps: string | ((board: BoardChoice) => string) }> = {
  "oryx-source": {
    tool: "Oryx",
    steps: "Open your layout in Oryx, choose Download source, and drop the .zip it gives you.",
    accepts: ".zip",
    extensions: [".zip"],
    link: { label: "Open Oryx", href: "https://configure.zsa.io" },
  },
  "zmk-layout-editor-keymap": {
    tool: "the Layout Editor",
    steps: "Open your layout in the MoErgo Layout Editor, choose Export, and drop the .keymap file.",
    accepts: ".keymap",
    extensions: [".keymap"],
    link: { label: "Open the Layout Editor", href: "https://my.glove80.com" },
  },
  "zmk-keymap": {
    tool: "your ZMK config",
    // The board's own file when the board list sends it (R7-13): the Keebart Corne's is not corne.keymap.
    steps: (board) => board.keymapFile === undefined ? "Drop the .keymap file from the config folder of your zmk-config repository." : `Drop ${board.keymapFile} from your zmk-config repository.`,
    accepts: ".keymap",
    extensions: [".keymap"],
  },
  "karabiner-json": {
    tool: "Karabiner-Elements",
    steps: "Read Karabiner's settings from this Mac, or drop a copy of ~/.config/karabiner/karabiner.json. keyloom only reads it: your rules stay in the file, and keyloom shows the edit that stops Karabiner grabbing the built-in keyboard.",
    accepts: ".json",
    extensions: [".json"],
    readFromMac: true,
  },
  "qmk-keymap": {
    tool: "your QMK keymap",
    steps: "Drop your keymap's keymap.json, or zip the keymap folder with keymap.c in it and drop the .zip.",
    accepts: ".zip or keymap.json",
    extensions: [".zip", ".json"],
  },
};

const OFF_MAC_STEPS = "Copy ~/.config/karabiner/karabiner.json from your Mac and drop it here. keyloom only reads it: your rules stay in the file, and keyloom shows the edit that stops Karabiner grabbing the built-in keyboard.";

const FALLBACK: ExportGuide = { tool: "your editor", steps: "Drop the file the importer reads.", accepts: ".zip or .keymap", extensions: [".zip", ".keymap"] };

/** The first importer the board lists that has a guide; a board with only unknown importers still gets a card, with a plain fallback. */
export function guideFor(board: BoardChoice): ExportGuide {
  const guide = nativeGuide(board);
  if (guide.extensions.includes(".json")) return guide;
  return { ...guide, accepts: `${guide.accepts} or keyloom JSON`, extensions: [...guide.extensions, ".json"] };
}

function nativeGuide(board: BoardChoice): ExportGuide {
  for (const id of board.importers) {
    const guide = GUIDES[id];
    if (guide === undefined) continue;
    if (guide.readFromMac === true && board.needsMac === true) {
      const { readFromMac: _, ...rest } = guide;
      return { ...rest, steps: OFF_MAC_STEPS };
    }
    return { ...guide, steps: typeof guide.steps === "string" ? guide.steps : guide.steps(board) };
  }
  return FALLBACK;
}

/**
 * The setup card's line under "Import a layout" (R6-11): where this board's layout comes from, from the same guide its import card uses.
 * A board the page can't look up gets a line that fits every board.
 */
export function importLine(board: BoardChoice | undefined): string {
  if (board === undefined) return "Drop the file your keyboard's own editor exports.";
  const guide = guideFor(board);
  return guide.readFromMac ? `Bring in what you set up in ${guide.tool}.` : `Drop the file from ${guide.tool}.`;
}

/**
 * The import screen's intro (R8-18), true for the cards it shows: one card says where its own layout comes from (an editor's export, a
 * zmk-config's .keymap, or Karabiner's settings on this Mac); several say that each card does.
 */
export function importIntro(shown: readonly BoardChoice[]): string {
  const one = shown.length === 1 ? shown[0] : undefined;
  if (one === undefined) return "Each card says where that keyboard's layout comes from and how to bring it in. Every layer shows up here, and nothing reaches a keyboard until you apply a change.";
  const guide = guideFor(one);
  const how = guide.link !== undefined ? `Export your layout from ${guide.tool} and drop the file on its card.`
    : guide.readFromMac === true ? `Read your ${guide.tool} settings from this Mac with the button on its card, or drop a copy of the file.`
    : `Drop the file from ${guide.tool} on its card.`;
  const reaches = one.firmware === "kanata" ? "nothing changes on your MacBook" : "nothing reaches the keyboard";
  return `${how} You can also import a keyloom JSON file. Every layer shows up here, and ${reaches} until you apply a change.`;
}

export const importCommand = (board: BoardChoice, activities: readonly ReviewActivity[] = []): string => `keyloom import --board ${board.id}${activities.length ? ` --activities ${activities.join(",")}` : ""} <file>`;

export function acceptsFile(guide: ExportGuide, filename: string): boolean {
  const name = filename.toLowerCase();
  return guide.extensions.some((extension) => name.endsWith(extension));
}

/**
 * Whether a failed "Read it from this Mac" offers Start blank (R3-12): only when this Mac has no Karabiner settings at all, so there is
 * nothing to bring in and a blank config is the way on. A refused or odd file keeps the drop, since the settings exist.
 */
export const offersStartBlank = (code: string | undefined): boolean => code === "karabiner_missing";

/** `base`, or `base 2`, `base 3`… : the first that no existing config uses. */
export function firstFreeName(base: string, taken: readonly string[]): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base} ${n}`)) return `${base} ${n}`;
}
