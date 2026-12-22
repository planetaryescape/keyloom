import { BOARDS, FIXED, SCRIPT, STOCK } from "../keyboard/boards.ts";
import { Drawing } from "../keyboard/draw.ts";
import type { Rig } from "../keyboard/bundle.ts";
import { centimetres, fingersOf, finder, inWords, out, stitch } from "../keyboard/thread.ts";
import { type Press, codeFor, example, survivors } from "../keyboard/typing.ts";
import { need, still } from "./page.ts";

const PROMPTS = ["Type what's on the space bar. It stays on this page.", "Is it? Change that to “fine”.", "Be honest. Make it “the problem”.", "There it is."];
const EXAMPLE = example(SCRIPT);
const LAST_STEP = BOARDS.length - 1;
const FIRST_SPLIT = 2;
const IDLE = 5000;
const HANDS = matchMedia("(pointer: coarse) and (hover: none)");
const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

const section = need("#instrument");
const pin = need(".pin");
const line = need<HTMLInputElement>("#line");
const ghost = need("#ghost");
const prompt = need("#prompt");
const travel = need("#travel");
const where = need("#where");
const steps = [...section.querySelectorAll<HTMLElement>(".step")];
const fix = need("#fix");
const fingers = fingersOf(BOARDS[FIXED] ?? (() => { throw new Error("no laptop"); })());
const finders = BOARDS.map((board, index) => finder(board, index !== STOCK));
const lanes = need(".lanes");
const field = need(".field");
const WAYS = ["stone", "stone", "slate", "sand", "sage"] as const;
const LANES = 10;
const EDGE = 12;
const SWEEP = 860;

function rigFor(svg: SVGSVGElement): Rig {
  const frame = svg.getBoundingClientRect();
  const room = document.documentElement.clientWidth;
  const gap = lanes.offsetHeight / LANES;
  const margin = pin.getBoundingClientRect();
  return {
    edge: room - frame.left + EDGE,
    column: room < SWEEP ? null : margin.right - frame.left - gap * (LANES - 1),
    top: need(".words").getBoundingClientRect().top - frame.top + gap * 0.6,
    lane: lanes.getBoundingClientRect().top - frame.top + gap / 2,
    gap,
    bend: gap * 1.6,
  };
}

function seat() {
  const bar = drawing.boxOf("Space");
  if (bar === null) return;
  const stage = drawing.svg.getBoundingClientRect();
  const from = pin.getBoundingClientRect();
  field.style.setProperty("--x", `${(stage.left - from.left + bar.left).toFixed(1)}px`);
  field.style.setProperty("--y", `${(stage.top - from.top + bar.top).toFixed(1)}px`);
  field.style.setProperty("--w", `${bar.width.toFixed(1)}px`);
  field.style.setProperty("--h", `${bar.height.toFixed(1)}px`);
}
const drawing: Drawing = new Drawing(need<SVGSVGElement & HTMLElement>("svg.keys"), BOARDS, (index) => index !== STOCK, rigFor, () => queueMicrotask(seat));

let presses: Press[] = [];
let ours = false;
let fixed = false;
let settled = true;
let target = 0;
let step = 0;
let board = STOCK;
let playing = 0;
let settling = 0;
let teased = false;
let note = PROMPTS[0] ?? "";

const thumbName = isMac ? "right ⌘" : "right Alt";
for (const span of document.querySelectorAll("[data-thumb]")) span.textContent = thumbName;

export const typed = () => presses;
export const isOurs = () => ours;
const tell = () => document.dispatchEvent(new Event("typed"));

const viaThumb = () => fixed || board >= FIRST_SPLIT;
const sentence = (thumb: boolean, at: number) => {
  const find = finders[at];
  return find ? centimetres(stitch(presses, fingers, thumb), find) : 0;
};
const backspaceOnly = (thumb: boolean) => {
  const find = finders[thumb ? FIXED : STOCK];
  return find ? centimetres(stitch(presses, fingers, thumb).filter((each) => each.backspace), find) : 0;
};

function sew(animate: boolean) {
  const moves = animate && !still.matches;
  drawing.sew(stitch(presses, fingers, viaThumb(), settled), moves);
  drawing.reach(settled ? null : out(presses, fingers, viaThumb()), moves);
  const at = board >= FIRST_SPLIT ? board : fixed ? FIXED : STOCK;
  travel.textContent = inWords(sentence(viaThumb(), at));
  where.textContent = at === STOCK || at === FIXED ? "of finger travel" : `on a ${BOARDS[at]?.name ?? ""}`;
}

function ghostText() {
  const wanted = SCRIPT[target] ?? "";
  const follows = wanted.startsWith(line.value.toLowerCase());
  ghost.replaceChildren();
  if (!follows || line.scrollWidth > line.clientWidth + 1) return;
  const hidden = document.createElement("span");
  hidden.textContent = line.value;
  ghost.append(hidden, wanted.slice(line.value.length));
}

function tone() {
  const state = fix.dataset.state;
  drawing.mark("Backspace", "tone", board >= FIRST_SPLIT || fixed ? "live" : state === "proposed" ? "pending" : null);
  drawing.mark("FarBackspace", "tone", board < FIRST_SPLIT && !fixed && step === 1 ? "found" : null);
  section.dataset.watch = step !== 1 ? "" : viaThumb() ? "right-thumb" : "right-pinky";
}

function caption(text = note) {
  note = text;
  const words = step >= FIRST_SPLIT ? HANDS.matches ? "Same fingers." : "Same sentence, same fingers." : step === 1 && fixed ? HANDS.matches ? "New thumb." : "Same sentence, new thumb." : note;
  if (prompt.textContent !== words) prompt.textContent = words;
}

function facts() {
  const { trips } = survivors(presses);
  need("#trips").textContent = trips === 1 ? "once" : trips === 2 ? "twice" : `${trips} times`;
  need("#far").textContent = inWords(backspaceOnly(false));
  need("#near").textContent = inWords(backspaceOnly(true));
  need("#whose").textContent = ours ? "In our example, your" : "Your";
}

function refresh(animate = false) {
  sew(animate);
  facts();
  tone();
  caption();
  tell();
}

function light(code: string, on: boolean) {
  const id = code === "Backspace" && !viaThumb() ? "FarBackspace" : code;
  drawing.mark(id, "down", on ? "true" : null);
}

function follow() {
  const value = line.value.trim().toLowerCase();
  if (value === SCRIPT[target]) target += 1;
  else if (!teased && target === 0 && value !== "" && !(SCRIPT[0] ?? "").startsWith(line.value.toLowerCase())) {
    teased = true;
    caption("Typo. Good, we needed one.");
    ghostText();
    return;
  }
  const words = PROMPTS[target] ?? "";
  if (!teased || target > 0 || (SCRIPT[0] ?? "").startsWith(line.value.toLowerCase())) caption(words);
  ghostText();
  if (target === SCRIPT.length && step === 0) setTimeout(() => step === 0 && goTo(1), 1100);
}

function settle() {
  clearTimeout(settling);
  settled = false;
  settling = window.setTimeout(() => {
    settled = true;
    refresh(true);
  }, 450);
}

const down = new Map<string, Press>();
let thumbAlone = false;
const isThumb = (event: KeyboardEvent) => fixed && event.code === (isMac ? "MetaRight" : "AltRight");

function press(code: string, char: string): Press {
  const made: Press = { code, char, down: performance.now(), up: performance.now() + 100, deletes: 0 };
  presses.push(made);
  return made;
}

function startOwn() {
  if (!ours && playing === 0) return;
  stopPlaying();
  presses = [];
  line.value = "";
  target = 0;
  ours = false;
}

line.addEventListener("keydown", (event) => {
  if (isThumb(event)) {
    event.preventDefault();
    if (!event.repeat) {
      thumbAlone = true;
      light("Backspace", true);
    }
    return;
  }
  thumbAlone = false;
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === "Enter" && line.value !== "") {
    goTo(1);
    return;
  }
  if (event.repeat) return;
  const typing = event.key.length === 1;
  if (typing && step === 0) startOwn();
  const code = event.key === "Backspace" ? "Backspace" : typing ? codeFor(event.key) || event.code : event.code;
  light(code, true);
  if (event.key === "Backspace" ? line.value === "" : !typing) return;
  down.set(event.code, press(code, typing ? event.key : ""));
  settle();
  sew(true);
});

addEventListener("keyup", (event) => {
  if (isThumb(event)) {
    event.preventDefault();
    light("Backspace", false);
    if (thumbAlone && document.activeElement === line && line.value !== "") {
      press("Backspace", "").deletes = 1;
      line.value = line.value.slice(0, -1);
      need("#proof").textContent = "There. Your little finger can sit down.";
      ghostText();
      refresh(true);
    }
    thumbAlone = false;
    return;
  }
  const held = down.get(event.code);
  if (held) held.up = performance.now();
  down.delete(event.code);
  light(event.key === "Backspace" ? "Backspace" : (event.key.length === 1 && codeFor(event.key)) || event.code, false);
});

addEventListener("blur", () => {
  for (const { code } of down.values()) light(code, false);
  down.clear();
});

let before = "";
line.addEventListener("input", () => {
  const lost = before.length - line.value.length;
  const last = presses.at(-1);
  if (lost > 0 && last?.code === "Backspace") last.deletes += lost;
  if (line.value === "") presses = [];
  before = line.value;
  follow();
  refresh(true);
});
line.addEventListener("focus", () => { before = line.value; });

addEventListener("keydown", (event) => {
  if (document.activeElement !== document.body || step !== 0 || line.readOnly) return;
  if (event.ctrlKey || event.metaKey || event.altKey || !/^[a-z]$/i.test(event.key)) return;
  line.focus({ preventScroll: true });
  line.dispatchEvent(new KeyboardEvent("keydown", { key: event.key, code: event.code, shiftKey: event.shiftKey }));
});

function stopPlaying() {
  clearTimeout(playing);
  playing = 0;
  for (const slot of drawing.slots) drawing.mark(slot.id, "down", null);
}

function useExample() {
  stopPlaying();
  presses = [...EXAMPLE];
  ours = true;
  settled = true;
  target = SCRIPT.length;
  line.value = SCRIPT.at(-1) ?? "";
  before = line.value;
  caption(HANDS.matches ? "Our typing." : "Our typing, since you kept your hands to yourself.");
  ghostText();
  refresh();
}

function play() {
  if (still.matches) {
    useExample();
    return;
  }
  stopPlaying();
  presses = [];
  ours = true;
  line.value = "";
  target = SCRIPT.length;
  settled = false;
  ghostText();
  caption(HANDS.matches ? "Our typing." : "Our hands. Your turn next.");
  const next = (index: number) => {
    const each = EXAMPLE[index];
    if (each === undefined) {
      playing = 0;
      settled = true;
      refresh(true);
      return;
    }
    presses.push(each);
    line.value = each.code === "Backspace" ? line.value.slice(0, -1) : line.value + each.char;
    before = line.value;
    light(each.code, true);
    setTimeout(() => light(each.code, false), 90);
    sew(true);
    playing = window.setTimeout(() => next(index + 1), (EXAMPLE[index + 1]?.down ?? each.down) - each.down);
  };
  next(0);
}
need("#play-ours").addEventListener("click", play);

const REVEAL = { ask: "#ask-body", proposed: "#proposal-body", done: "#done-body" } as const;
function turn(state: keyof typeof REVEAL, focus?: string) {
  fix.dataset.state = state;
  for (const [name, selector] of Object.entries(REVEAL)) need(selector).hidden = name !== state;
  fixed = state === "done";
  drawing.stand({ from: fixed ? FIXED : STOCK, to: fixed ? FIXED : STOCK, along: 0 });
  refresh(true);
  if (focus) need(focus).focus({ preventScroll: true });
}
need("#ask").addEventListener("click", () => turn("proposed", "#apply"));
need("#not-this").addEventListener("click", () => turn("ask", "#ask"));
need("#put-back").addEventListener("click", () => turn("ask", "#ask"));
need("#apply").addEventListener("click", () => {
  turn("done");
  if (HANDS.matches) need("#proof").hidden = true;
  else {
    line.focus({ preventScroll: true });
    line.setSelectionRange(line.value.length, line.value.length);
  }
});

const ease = (value: number) => (value < 0.5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2);
const room = () => section.offsetHeight - pin.offsetHeight;

function goTo(index: number) {
  scrollTo({ top: section.offsetTop + (room() * index) / LAST_STEP, behavior: still.matches ? "auto" : "smooth" });
}

function look() {
  const along = Math.min(LAST_STEP, Math.max(0, ((scrollY - section.offsetTop) / Math.max(1, room())) * LAST_STEP));
  const now = Math.round(along);
  const base = Math.floor(along);
  const part = Math.min(1, Math.max(0, (along - base - 0.28) / 0.44));
  const laptop = fixed ? FIXED : STOCK;
  const from = base < FIRST_SPLIT ? laptop : base;
  const to = base + 1 < FIRST_SPLIT ? laptop : Math.min(LAST_STEP, base + 1);
  section.dataset.moving = String(from !== to && part > 0 && part < 1);
  drawing.stand(from === to ? { from, to, along: 0 } : { from, to, along: still.matches ? Math.round(part) : ease(part) });
  const nearest = part < 0.5 ? from : to;
  if (along > 0.4 && survivors(presses).trips === 0) useExample();
  if (now === step && nearest === board) return;
  step = now;
  board = nearest;
  section.dataset.step = String(step);
  section.dataset.way = WAYS[board];
  document.dispatchEvent(new Event("recolour"));
  steps.forEach((each, index) => { each.dataset.on = String(index === step); });
  sew(false);
  tone();
  caption();
}

let queued = false;
function onScroll() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    look();
  });
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", () => { ghostText(); onScroll(); });
steps.forEach((each, index) => {
  each.addEventListener("focusin", () => { if (index !== step) goTo(index); });
});
for (const button of section.querySelectorAll<HTMLButtonElement>("[data-go]")) button.addEventListener("click", () => goTo(Number(button.dataset.go)));

if (HANDS.matches) {
  line.readOnly = true;
  line.tabIndex = -1;
}
ghostText();
look();
refresh();
if (!still.matches && step === 0) {
  section.dataset.arrive = "true";
  setTimeout(() => { delete section.dataset.arrive; }, 1200);
}
if (HANDS.matches && step === 0) play();
else if (!still.matches) {
  setTimeout(() => { if (step === 0 && presses.length === 0 && line.value === "" && playing === 0) play(); }, IDLE);
}
