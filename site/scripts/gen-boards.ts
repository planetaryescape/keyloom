import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type App, type ChangeOp, type PutOutcome, applyChange, checkChange, closeApp, generateFirmware, getLayout, importLayout, newConfig, openApp, proposeChange, putConfig, showBoard } from "../../src/app/index.ts";
import { describeKey } from "../../src/layout/describe.ts";
import type { Binding, Layout } from "../../src/layout/schema.ts";
import roster from "../src/roster.json";
import type { Board, BoardName } from "../src/keyboard/types.ts";
import { writeSite } from "./generated.ts";
import { boardShape, drawLines, parted } from "./line-art.ts";

const ORYX = join(import.meta.dir, "../../test/fixtures/oryx/synchronized");
const MOONLANDER = { base: "layer-0", backspace: 28, thumb: 70 };

const DOM_CODES: Record<string, string> = {
  SPACE: "Space", BACKSPACE: "Backspace", ENTER: "Enter", TAB: "Tab", ESCAPE: "Escape", CAPS_LOCK: "CapsLock",
  COMMA: "Comma", DOT: "Period", SLASH: "Slash", SEMICOLON: "Semicolon", QUOTE: "Quote", MINUS: "Minus", EQUAL: "Equal", GRAVE: "Backquote",
  LEFT_BRACKET: "BracketLeft", RIGHT_BRACKET: "BracketRight", BACKSLASH: "Backslash",
  LEFT_SHIFT: "ShiftLeft", RIGHT_SHIFT: "ShiftRight", LEFT_CTRL: "ControlLeft", RIGHT_CTRL: "ControlRight",
  LEFT_ALT: "AltLeft", RIGHT_ALT: "AltRight", LEFT_GUI: "MetaLeft", RIGHT_GUI: "MetaRight",
  LEFT: "ArrowLeft", RIGHT: "ArrowRight", UP: "ArrowUp", DOWN: "ArrowDown",
};
const WORDS: Record<string, string> = {
  "⌫": "delete", "⌘": "cmd", "⌥": "opt", "⌃": "ctrl", "⇧": "shift", "⏎": "return", "⇥": "tab", "⎋": "esc", "␣": "space", "✦": "hyper", "⇪": "caps",
  Backspace: "delete", Space: "space", Esc: "esc", Enter: "return", Tab: "tab",
};

const domCode = (code: string) => (/^[A-Z]$/.test(code) ? `Key${code}` : /^N\d$/.test(code) ? `Digit${code.slice(1)}` : (DOM_CODES[code] ?? code));

function tapCode(binding: Binding | undefined, tap: string, finger: string): string {
  if (tap === "shift") return finger.startsWith("left") ? "ShiftLeft" : "ShiftRight";
  const key = binding?.kind === "key" ? binding : binding?.kind === "holdTap" && "code" in binding.tap ? binding.tap : null;
  return key === null || (key.mods?.length ?? 0) > 0 ? "" : domCode(key.code);
}

const word = (label: string | undefined) => (label === undefined || /✦./.test(label) ? "" : (WORDS[label] ?? label));

function board(name: BoardName, boardId: string, layout: Layout): Board {
  const { definition, geometry } = showBoard(boardId);
  const shape = boardShape({ keys: geometry.keys, hands: definition.hands, display: definition.display });
  const layer = layout.layers[0];
  if (layer === undefined) throw new Error(`${name} has no layer`);
  return {
    name: definition.name.replace(/^foostan |^MoErgo |^ZSA /, ""),
    box: shape.box,
    body: shape.body,
    keys: shape.caps.map((cap, position) => {
      const legend = describeKey(layout, 0, position)?.legend;
      if (legend === undefined) throw new Error(`${name} has no key ${position}`);
      const hold = legend.kind === "holdTap" ? word(legend.hold) : "";
      const tap = word("tap" in legend ? legend.tap : undefined);
      const finger = definition.fingers?.[String(position)] ?? "";
      return { ...cap, code: tapCode(layer.bindings[position], tap, finger), tap, hold, finger };
    }),
  };
}

const FUNCTION_ROW_ENDS = 1.05;

function typingRows(whole: Board): Board {
  const keys = whole.keys.filter((key) => key.at[1] > FUNCTION_ROW_ENDS);
  const xs = keys.flatMap((key) => key.outline.map(([x]) => x));
  const ys = keys.flatMap((key) => key.outline.map(([, y]) => y));
  const [x, y] = [Math.min(...xs) - 0.05, Math.min(...ys) - 0.05];
  const box = [x, y, Math.max(...xs) + 0.05 - x, Math.max(...ys) + 0.05 - y].map((value) => Number(value.toFixed(2)));
  return { ...whole, name: "MacBook", box: [box[0] ?? 0, box[1] ?? 0, box[2] ?? 0, box[3] ?? 0], body: "", keys };
}

function change(app: App, layoutId: string, ops: ChangeOp[], explanation: string): Layout {
  const verdict = checkChange(app, layoutId, { ops });
  if (!verdict.ok) throw new Error(`the validator refused a demo change: ${JSON.stringify(verdict.errors)}`);
  applyChange(app, proposeChange(app, layoutId, { ops, explanation, source: "editor" }).id);
  return getLayout(app, layoutId).document;
}

function laptopFix(stock: Layout): ChangeOp[] {
  const layer = stock.layers[0];
  const position = layer?.bindings.findIndex((binding) => binding.kind === "key" && binding.code === "RIGHT_GUI") ?? -1;
  if (layer === undefined || position === -1) throw new Error("the MacBook starting layout has no right Command key");
  const profile = { id: "thumb", name: "Thumb", firmware: "kanata" as const, options: { "hold-ms": 200, "tap-repress-ms": 200, variant: "tap-hold-press" as const } };
  return [
    { op: "upsertHoldTapProfile", profile },
    { op: "setBinding", at: { layerId: layer.id, position }, binding: { kind: "holdTap", tap: { code: "BACKSPACE" }, hold: { mods: ["RGUI"] }, profileId: profile.id } },
    { op: "dropFunction", function: "key:RIGHT_GUI", reason: "Holding the same key still gives Command" },
  ];
}

const MOONLANDER_FIX: ChangeOp[] = [
  { op: "swapTaps", a: { layerId: MOONLANDER.base, position: MOONLANDER.backspace }, b: { layerId: MOONLANDER.base, position: MOONLANDER.thumb } },
];

function corneFix(copied: Layout): ChangeOp[] {
  const layer = copied.layers[0];
  const position = layer?.bindings.findIndex((binding) => binding.kind === "key" && binding.code === "RIGHT" && binding.mods?.includes("RCTL")) ?? -1;
  if (layer === undefined || position === -1) throw new Error("the Corne copy has no Control-Right key to give up");
  return [
    { op: "setBinding", at: { layerId: layer.id, position }, binding: { kind: "key", code: "BACKSPACE" } },
    { op: "dropFunction", function: "key:RIGHT+RCTL", reason: "Traded for Backspace on the thumb" },
  ];
}

const SOURCES: Record<BoardName, { file: string; line: RegExp }> = {
  laptop: { file: "keyloom.kbd", line: /\(tap-hold-press [^\n]*\bbspc\b[^\n]*\)/ },
  moonlander: { file: "keymap.c", line: /LT\(\w+, KC_(?:BSPC|BACKSPACE)\)/ },
  corne: { file: ".keymap", line: /&\w+ (?:\w+ )?(?:BSPC|BACKSPACE)\b/ },
  glove80: { file: ".keymap", line: /&\w+ \w+ (?:BSPC|BACKSPACE)\b/ },
};

async function source(app: App, name: BoardName, id: string, dir: string): Promise<string> {
  const { dir: out, files } = await generateFirmware(app, id, { out: join(dir, `source-${name}`) });
  const file = files.find((path) => path.endsWith(SOURCES[name].file));
  if (file === undefined) throw new Error(`${name}: no ${SOURCES[name].file} in ${files.join(", ")}`);
  const match = readFileSync(join(out, file), "utf8").match(SOURCES[name].line);
  if (match === null) throw new Error(`${name}: no Backspace on a thumb key in ${file}`);
  return match[0].trim();
}

function copyFacts(put: PutOutcome) {
  return {
    layers: put.layers.length,
    carried: put.layers.reduce((sum, layer) => sum + layer.carried, 0),
    guessed: put.layers.reduce((sum, layer) => sum + layer.guessed, 0),
    left: put.notCarried.length,
  };
}

const dir = mkdtempSync(join(tmpdir(), "keyloom-site-"));
const app = openApp({ dataDir: dir });
try {
  const mac = newConfig(app, { from: "blank", board: "apple/macbook-ansi", name: "My MacBook" });
  const stock = getLayout(app, mac.id).document;
  const { layoutId } = await importLayout(app, { board: "zsa/moonlander", source: ORYX, name: "My Moonlander", reviewActivities: [] });
  const boards: Partial<Record<BoardName, Board>> = {
    laptop: typingRows(board("laptop", "apple/macbook-ansi", change(app, mac.id, laptopFix(stock), "Backspace on the thumb"))),
    moonlander: board("moonlander", "zsa/moonlander", change(app, layoutId, MOONLANDER_FIX, "Backspace on the thumb")),
  };
  const configs = new Map<BoardName, string>([["laptop", mac.id], ["moonlander", layoutId]]);
  const copies: Record<string, ReturnType<typeof copyFacts>> = {};
  for (const [name, boardId] of [["corne", "foostan/corne"], ["glove80", "moergo/glove80"]] as const) {
    const put = putConfig(app, { from: layoutId, board: boardId, name, reviewActivities: [] });
    const chosen = put.proposals.at(-1);
    if (chosen === undefined) throw new Error(`no proposal for ${boardId}`);
    applyChange(app, chosen.changeSetId);
    const copied = getLayout(app, put.config.id).document;
    boards[name] = board(name, boardId, name === "corne" ? change(app, put.config.id, corneFix(copied), "Backspace back on the thumb") : copied);
    configs.set(name, put.config.id);
    copies[name] = copyFacts(put);
  }
  const sources = Object.fromEntries(await Promise.all([...configs].map(async ([name, id]) => [name, await source(app, name, id, dir)] as const)));
  const wall = [
    { name: "Corne Choc Pro", ...drawBoard("keebart/corne-choc-pro-bt") },
    { name: "Ploopy A+", ...drawBoard("ploopy/aplus") },
    ...roster.map(({ name, keys, hands }) => ({ name, ...drawLines(parted({ keys, hands })) })),
  ];
  writeSite("src/generated/boards.json", `${JSON.stringify({ boards, stock: typingRows(board("laptop", "apple/macbook-ansi", stock)).keys.map(({ tap, hold }) => ({ tap, hold })), copies, sources, wall })}\n`);
  const { definition, geometry } = showBoard("zsa/moonlander");
  writeSite("src/generated/try.json", `${JSON.stringify({ document: getLayout(app, layoutId).document, board: definition, geometry })}\n`);
  for (const [name, { keys, box }] of Object.entries(boards)) {
    console.log(`${name} ${box.join(" ")} | ${keys.map((key) => `${key.code || "-"}:${key.tap}${key.hold && `/${key.hold}`}:${key.finger}`).join(" ")}`);
  }
  console.log(copies, sources);
} finally {
  closeApp(app);
  rmSync(dir, { recursive: true, force: true });
}

function drawBoard(boardId: string) {
  const { definition, geometry } = showBoard(boardId);
  return drawLines({ keys: geometry.keys, hands: definition.hands, display: definition.display });
}
