import { SCRIPT } from "../keyboard/boards.ts";
import { type Press, example, holdLength, isHomeRow, longestHold, read, survivors } from "../keyboard/typing.ts";
import { isOurs, typed } from "./instrument.ts";
import { need } from "./page.ts";

const EXAMPLE_NOTE = matchMedia("(pointer: coarse) and (hover: none)").matches
  ? "This is our example typing. Open the page on a computer and it uses yours."
  : "This is our example typing. Go back up and type your own, and it changes to yours.";
const FINGER: Readonly<Record<string, string>> = {
  KeyA: "pinky", KeyS: "ring", KeyD: "middle", KeyF: "index", KeyJ: "index", KeyK: "middle", KeyL: "ring", Semicolon: "pinky",
};
const LONGEST_DRAWN = 340;

const EXAMPLE = example(SCRIPT);
const limit = need<HTMLInputElement>("#limit");
const chart = need("#holds");
const threads = need("#threads");
const output = need("#limit-out");
const sentence = need("#sentence");
const verdict = need("#verdict");
const whose = need("#whose-typing");

const text = (presses: readonly Press[]) => survivors(presses).kept.map(({ char }) => char).join("");

function source(): { presses: readonly Press[]; ours: boolean } {
  const presses = typed();
  const usable = !isOurs() && longestHold(presses) !== null && text(presses).trim().length >= 12;
  return usable ? { presses, ours: false } : { presses: EXAMPLE, ours: true };
}

function hang(presses: readonly Press[]) {
  const { kept } = survivors(presses);
  chart.style.setProperty("--letters", String(kept.length));
  threads.replaceChildren(...kept.map((press) => {
    const each = document.createElement("span");
    const letter = document.createElement("b");
    const thread = document.createElement("i");
    letter.textContent = press.char;
    each.style.setProperty("--ms", String(Math.min(LONGEST_DRAWN, Math.round(holdLength(press)))));
    if (isHomeRow(press)) each.dataset.finger = FINGER[press.code];
    each.append(letter, thread);
    return each;
  }));
}

function show() {
  const { presses, ours } = source();
  const value = limit.valueAsNumber;
  const { tokens, misfires } = read(presses, value);
  chart.style.setProperty("--limit", String(value));
  tokens.forEach(({ kind }, index) => {
    const thread = threads.children[index];
    if (thread instanceof HTMLElement) thread.dataset.kind = kind;
  });
  sentence.replaceChildren(...tokens.map(({ text: shown, kind }) => {
    if (kind === "typed") return document.createTextNode(shown);
    const mark = document.createElement(kind === "shortcut" ? "kbd" : "mark");
    mark.dataset.kind = kind;
    mark.textContent = shown;
    return mark;
  }));
  output.textContent = `${value} ms`;
  const slowest = longestHold(presses);
  if (slowest === null) return;
  const most = Math.round(holdLength(slowest));
  const key = slowest.char.toUpperCase();
  const [subject, owner] = ours ? ["We", "our"] : ["You", "your"];
  verdict.textContent = misfires === 0
    ? `Clean. ${subject} held ${key} longest, for ${most} ms, so anything above that is safe. Go much higher and the keyboard feels slow when you mean to hold.`
    : `${misfires === 1 ? "One letter" : `${misfires} letters`} held past ${value} ms. The keyboard took ${misfires === 1 ? "it" : "them"} for ${misfires === 1 ? "a shortcut" : "shortcuts"}, and it isn't sorry. The slowest was ${owner} ${key}, at ${most} ms.`;
  whose.textContent = ours ? EXAMPLE_NOTE : "This is what you typed at the top of the page, with your own timing. It never left the page.";
}

function redraw() {
  hang(source().presses);
  show();
}

function setFrom(event: PointerEvent) {
  const box = limit.getBoundingClientRect();
  const [low, high] = [Number(limit.min), Number(limit.max)];
  const handle = parseFloat(getComputedStyle(chart).getPropertyValue("--handle")) || 0;
  const along = (event.clientY - box.top - handle / 2) / (box.height - handle);
  limit.value = String(low + Math.min(1, Math.max(0, along)) * (high - low));
  show();
}

chart.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "mouse" || event.button !== 0 || event.target === limit) return;
  event.preventDefault();
  chart.setPointerCapture(event.pointerId);
  limit.focus({ preventScroll: true });
  setFrom(event);
});
chart.addEventListener("pointermove", (event) => {
  if (chart.hasPointerCapture(event.pointerId)) setFrom(event);
});
limit.addEventListener("input", show);
document.addEventListener("typed", redraw);
redraw();
