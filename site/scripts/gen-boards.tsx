import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { type App, type ChangeOp, type PutOutcome, applyChange, checkChange, closeApp, generateFirmware, getLayout, importLayout, newConfig, openApp, proposeChange, putConfig, showBoard } from "../../src/app/index.ts";
import { applyOps } from "../../src/layout/apply-ops.ts";
import { describeKey } from "../../src/layout/describe.ts";
import type { Layout } from "../../src/layout/schema.ts";
import { Keyboard } from "../../src/web/keyboard/Keyboard.tsx";
import { caseParts } from "../../src/web/keyboard/case-shape.ts";
import { applyDisplayRotation } from "../../src/web/keyboard/geometry.ts";
import roster from "../src/roster.json";
import { writeSite } from "./generated.ts";
import { caseLines, drawLines, parted } from "./line-art.ts";

const UNIT = 58;
const NONE: ReadonlySet<number> = new Set();
const noop = () => {};
const ORYX = join(import.meta.dir, "../../test/fixtures/oryx/synchronized");
const BASE = "layer-0";
const ARROW_KEYS = { 36: "LEFT", 37: "DOWN", 38: "UP", 39: "RIGHT" } as const;

const ARROWS: ChangeOp[] = [
  { op: "addLayer", layer: { id: "arrows", name: "Arrows" }, afterLayerId: "layer-5" },
  ...Object.entries(ARROW_KEYS).map(([position, code]): ChangeOp => ({
    op: "setBinding", at: { layerId: "arrows", position: Number(position) }, binding: { kind: "key", code },
  })),
  { op: "setBinding", at: { layerId: BASE, position: 61 }, binding: { kind: "holdTap", tap: { code: "SPACE" }, hold: { layerId: "arrows" }, profileId: "layer-tap" } },
];
const BACKSPACE: ChangeOp[] = [{ op: "swapTaps", a: { layerId: BASE, position: 28 }, b: { layerId: BASE, position: 70 } }];

const FRAME = { width: 20.4, height: 10.2 };

const HOME_ROW = { A: "LCTL", S: "LALT", D: "LGUI", F: "LSFT", J: "RSFT", K: "RGUI", L: "RALT", SEMICOLON: "RCTL" } as const;

function homeRow(stock: Layout): ChangeOp[] {
  const base = stock.layers[0];
  if (base === undefined) throw new Error("the MacBook starting layout has no layer");
  const profile = {
    id: "home-row-mods", name: "Home-row mods", firmware: "kanata" as const,
    options: { "hold-ms": 200, "tap-repress-ms": 200, variant: "tap-hold-opposite-hand-release" as const },
  };
  return [
    { op: "upsertHoldTapProfile", profile },
    ...Object.entries(HOME_ROW).map(([code, mod]): ChangeOp => {
      const position = base.bindings.findIndex((binding) => binding.kind === "key" && binding.code === code);
      if (position === -1) throw new Error(`the MacBook starting layout has no ${code}`);
      return { op: "setBinding", at: { layerId: base.id, position }, binding: { kind: "holdTap", tap: { code }, hold: { mods: [mod] }, profileId: profile.id } };
    }),
  ];
}

const SOURCES = {
  moonlander: { file: "keymap.c", line: /MT\(MOD_LALT, KC_S\)/ },
  glove80: { file: ".keymap", line: /&\w+ LALT S\b/ },
  corne: { file: ".keymap", line: /&\w+ LALT S\b/ },
  macbook: { file: "keyloom.kbd", line: /\(tap-hold\S* [\w$ ]*\bs lalt[^\n]*/ },
} as const;

type Drawn = { width: number; height: number; html: string; caps: string[] };

function draw(layout: Layout, boardId: string, layerIndex = 0): Drawn {
  const { definition, geometry } = showBoard(boardId);
  const keys = applyDisplayRotation(geometry.keys, definition.display);
  const markup = renderToStaticMarkup(
    <Keyboard
      keys={keys}
      keycaps={definition.display?.keycaps}
      hands={definition.hands}
      descriptions={keys.map((_, index) => describeKey(layout, layerIndex, index))}
      fingers={definition.fingers}
      layerName={layout.layers[layerIndex]?.name ?? "Base"}
      selected={null}
      partners={NONE}
      comboKeys={NONE}
      onSelect={noop}
      onPress={noop}
      display={definition.display}
      fitMin={UNIT}
    />,
  );
  const size = markup.match(/width:([\d.]+)px;height:([\d.]+)px/);
  if (size === null) throw new Error(`could not find the size of ${boardId}`);
  const html = outlined(scalable(markup), caseLines(caseParts(keys, definition.hands, definition.display)));
  const caps = [...html.matchAll(/<button\b[\s\S]*?<\/button>/g)].map((match) => match[0]);
  if (caps.length !== keys.length) throw new Error(`${boardId}: drew ${caps.length} caps for ${keys.length} keys`);
  return { width: Number(size[1]), height: Number(size[2]), html, caps };
}

const round = (value: number) => Number(value.toFixed(2));

function scalable(markup: string): string {
  return markup
    .replace(/style="([^"]*)"/g, (_all, style: string) =>
      `style="${style.replace(/(-?[\d.]+)px/g, (_px, value: string) => `calc(var(--k)*${round(Number(value))})`)}"`)
    .replace(/<button\b[^>]*>/g, (tag) => tag.replace(/ (?:tabindex|aria-label|aria-pressed|aria-describedby|title)="[^"]*"/gi, "").replace("<button", '<button tabindex="-1"'));
}

function outlined(markup: string, lines: string): string {
  const bare = markup.replace(/<span class="keyboard-(?:contact|glow)"[^>]*><\/span>/g, "").replaceAll('<span class="cap-seat" aria-hidden="true"></span>', "");
  const html = bare.replace(/(<svg class="keyboard-case"[^>]*>)[\s\S]*?<\/svg>/, (_all, open: string) => `${open}${lines}</svg>`);
  if (html === bare) throw new Error("the app's board has no case to draw");
  return html;
}

function boardLines(boardId: string, options: Parameters<typeof drawLines>[1]) {
  const { definition, geometry } = showBoard(boardId);
  return drawLines({ keys: geometry.keys, hands: definition.hands, display: definition.display }, options);
}

function keyFor(layout: Layout, code: string): number {
  const position = layout.layers[0]?.bindings.findIndex((binding) => (binding.kind === "holdTap" && "code" in binding.tap ? binding.tap.code : binding.kind === "key" ? binding.code : null) === code) ?? -1;
  if (position === -1) throw new Error(`the layout has no ${code}`);
  return position;
}

function changed(app: App, layoutId: string, ops: ChangeOp[]): Layout {
  const verdict = checkChange(app, layoutId, { ops });
  if (!verdict.ok) throw new Error(`the validator refused a demo change: ${JSON.stringify(verdict.errors)}`);
  const result = applyOps(getLayout(app, layoutId).document, ops);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.layout;
}

const inner = (cap: string) => cap.slice(cap.indexOf(">") + 1, cap.lastIndexOf("</button>"));

function differing(before: Drawn, after: Drawn): Record<string, string> {
  return Object.fromEntries(after.caps.flatMap((cap, index) => (cap === before.caps[index] ? [] : [[String(index), inner(cap)]])));
}

const dir = mkdtempSync(join(tmpdir(), "keyloom-site-"));
const app = openApp({ dataDir: dir });
try {
  const { layoutId } = await importLayout(app, { board: "zsa/moonlander", source: ORYX, name: "My Moonlander", reviewActivities: [] });
  const base = draw(getLayout(app, layoutId).document, "zsa/moonlander");
  const arrows = changed(app, layoutId, ARROWS);
  const held = draw(arrows, "zsa/moonlander", arrows.layers.findIndex((layer) => layer.id === "arrows"));
  const demos = {
    arrows: differing(base, draw(arrows, "zsa/moonlander")),
    backspace: differing(base, draw(changed(app, layoutId, BACKSPACE), "zsa/moonlander")),
    held: Object.fromEntries(Object.keys(ARROW_KEYS).map((index) => [index, inner(held.caps[Number(index)] ?? "")])),
  };
  const boards = new Map<string, Omit<Drawn, "caps">>([["moonlander", { width: base.width, height: base.height, html: base.html }]]);
  const copies = new Map<string, { layers: PutOutcome["layers"]; notCarried: number; combos: number }>();
  const configs = new Map<keyof typeof SOURCES, string>([["moonlander", layoutId]]);
  const laptop = newConfig(app, { from: "blank", board: "apple/macbook-ansi", name: "My MacBook" });
  configs.set("macbook", laptop.id);
  const ops = homeRow(getLayout(app, laptop.id).document);
  applyChange(app, proposeChange(app, laptop.id, { ops, explanation: "Home-row mods", source: "editor" }).id);
  const modded = draw(getLayout(app, laptop.id).document, "apple/macbook-ansi");
  boards.set("macbook", { width: modded.width, height: modded.height, html: modded.html });
  for (const [name, boardId] of [["glove80", "moergo/glove80"], ["corne", "foostan/corne"]] as const) {
    const put = putConfig(app, { from: layoutId, board: boardId, name, reviewActivities: [] });
    const chosen = put.proposals.at(-1);
    if (chosen === undefined) throw new Error(`no proposal for ${boardId}`);
    applyChange(app, chosen.changeSetId);
    const { width, height, html } = draw(getLayout(app, put.config.id).document, boardId);
    configs.set(name, put.config.id);
    boards.set(name, { width, height, html });
    copies.set(name, { layers: put.layers, notCarried: put.notCarried.length, combos: put.combos.copied.length });
  }
  const sources = Object.fromEntries(await Promise.all([...configs].map(async ([name, id]) => {
    const { dir: out, files } = await generateFirmware(app, id, { out: join(dir, `source-${name}`) });
    const source = SOURCES[name];
    const file = files.find((path) => path.endsWith(source.file));
    if (file === undefined) throw new Error(`${name}: no ${source.file} in ${files.join(", ")}`);
    const match = readFileSync(join(out, file), "utf8").match(source.line);
    if (match === null) throw new Error(`${name}: no hold-tap for S in ${file}`);
    return [name, { file, text: match[0].trim() }];
  })));
  const callouts = Object.fromEntries(([["moonlander", "zsa/moonlander"], ["glove80", "moergo/glove80"], ["macbook", "apple/macbook-ansi"]] as const).map(([name, boardId]) => {
    const layout = getLayout(app, configs.get(name) ?? "").document;
    return [name, boardLines(boardId, { mark: { position: keyFor(layout, "S"), text: "S" }, frame: FRAME })];
  }));
  const wall = [
    { name: "Corne Choc Pro", ...boardLines("keebart/corne-choc-pro-bt", { dishes: false }) },
    { name: "Ploopy A+", ...boardLines("ploopy/aplus", { dishes: false }) },
    ...roster.map(({ name, keys, hands }) => ({ name, ...drawLines(parted({ keys, hands }), { dishes: false }) })),
  ];
  writeSite("src/generated/boards.json", `${JSON.stringify({ boards: Object.fromEntries(boards), demos, copies: Object.fromEntries(copies), sources, callouts, wall })}\n`);
  console.log(sources);
  for (const [name, board] of boards) console.log(name, board.width, board.height, `${Math.round(board.html.length / 1024)} KB`);
} finally {
  closeApp(app);
  rmSync(dir, { recursive: true, force: true });
}
