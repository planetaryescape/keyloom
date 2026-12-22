import { SCRIPT } from "../keyboard/boards.ts";
import { type Press, example, holdLength, longestHold, read, survivors } from "../keyboard/typing.ts";
import { isOurs, typed } from "./instrument.ts";
import { need } from "./page.ts";

const EXAMPLE_NOTE = matchMedia("(pointer: coarse) and (hover: none)").matches
  ? "This is our example typing. Open the page on a computer and it uses yours."
  : "This is our example typing. Go back up and type your own, and it changes to yours.";

const EXAMPLE = example(SCRIPT);
const limit = need<HTMLInputElement>("#limit");
const output = need("#limit-out");
const sentence = need("#sentence");
const verdict = need("#verdict");
const whose = need("#whose-typing");
const longestMark = need("#longest");

const text = (presses: readonly Press[]) => survivors(presses).kept.map(({ char }) => char).join("");

function source(): { presses: readonly Press[]; ours: boolean } {
  const presses = typed();
  const usable = !isOurs() && longestHold(presses) !== null && text(presses).trim().length >= 12;
  return usable ? { presses, ours: false } : { presses: EXAMPLE, ours: true };
}

function show() {
  const { presses, ours } = source();
  const value = limit.valueAsNumber;
  const { tokens, misfires } = read(presses, value);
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
  const low = Number(limit.min);
  longestMark.style.setProperty("--at", String(Math.min(1, Math.max(0, (most - low) / (Number(limit.max) - low)))));
  const key = slowest.char.toUpperCase();
  const [subject, owner] = ours ? ["We", "our"] : ["You", "your"];
  verdict.textContent = misfires === 0
    ? `Clean. ${subject} held ${key} longest, for ${most} ms, so anything above that is safe. Go much higher and the keyboard feels slow when you mean to hold.`
    : `${misfires === 1 ? "One letter" : `${misfires} letters`} held past ${value} ms. The keyboard took ${misfires === 1 ? "it" : "them"} for ${misfires === 1 ? "a shortcut" : "shortcuts"}, and it isn't sorry. The slowest was ${owner} ${key}, at ${most} ms.`;
  whose.textContent = ours ? EXAMPLE_NOTE : "This is what you typed at the top of the page, with your own timing. It never left the page.";
}

limit.addEventListener("input", show);
document.addEventListener("typed", show);
show();
