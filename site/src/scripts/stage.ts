type Demo = "arrows" | "backspace";
type State = "idle" | "pending" | "syncing" | "done";

const KEYS = new Map<string, number>(Object.entries({
  Escape: 0, Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5, F5: 7, Digit6: 8, Digit7: 9, Digit8: 10, Digit9: 11, Digit0: 12, Minus: 13,
  KeyQ: 15, KeyW: 16, KeyE: 17, KeyR: 18, KeyT: 19, KeyY: 22, KeyU: 23, KeyI: 24, KeyO: 25, KeyP: 26, Backslash: 27, Backspace: 28,
  KeyA: 29, KeyS: 30, KeyD: 31, KeyF: 32, KeyG: 33, KeyH: 36, KeyJ: 37, KeyK: 38, KeyL: 39, Semicolon: 40, Quote: 41, Tab: 42,
  KeyZ: 43, KeyX: 44, KeyC: 45, KeyV: 46, KeyB: 47, KeyN: 48, KeyM: 49, Comma: 50, Period: 51, Slash: 52, F12: 53, Backquote: 54,
  ShiftLeft: 57, ShiftRight: 62, Enter: 58, Space: 61, BracketLeft: 63, BracketRight: 64,
}));
type Direction = "left" | "down" | "up" | "right";
const MOVES = new Map<string, Direction>([["KeyH", "left"], ["KeyJ", "down"], ["KeyK", "up"], ["KeyL", "right"]]);
const DEMOS = {
  arrows: {
    keys: [61],
    words: "Hold the right-hand Space and H J K L become arrows. Tap it and it's still a space. The cost: that key used to open Layer 3. The ' key still does.",
  },
  backspace: {
    keys: [28, 70],
    words: "Backspace swaps with F12, so it sits under your right thumb. Holding that key still opens Layer 4. The cost: F12 moves out to the pinky.",
  },
} satisfies Record<Demo, { keys: number[]; words: string }>;
const STEPS = [
  { step: "building", words: "Building…", ms: 1500 },
  { step: "restarting", words: "Restarting your Moonlander…", ms: 700 },
  { step: "writing", words: "Flashing…", ms: 1300 },
  { step: "verifying", words: "Checking it came back…", ms: 800 },
] as const;

const need = <T extends Element>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found;
};
const stage = need<HTMLElement>("#stage");
const statusWords = need<HTMLElement>("#status-words");
const field = need<HTMLTextAreaElement>("#try");
const touchSpace = need<HTMLButtonElement>("#touch-space");
const docks = { ask: need<HTMLElement>("#dock-ask"), proposal: need<HTMLElement>("#dock-proposal"), try: need<HTMLElement>("#dock-try"), done: need<HTMLElement>("#dock-done") };
const caps = new Map([...stage.querySelectorAll<HTMLElement>("button.cap")].map((cap) => [Number(cap.dataset.keyIndex), cap]));
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const coarse = matchMedia("(pointer: coarse)");
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let demo: Demo | null = null;
let state: State = "idle";
let run = 0;
const originals = new Map<number, string>();
const fading = new Map<number, number>();

function swap(key: number, template: string) {
  const cap = caps.get(key);
  const next = document.querySelector<HTMLTemplateElement>(`#cap-${template}-${key}`);
  if (!cap || !next) return;
  if (!originals.has(key)) originals.set(key, cap.innerHTML);
  cap.replaceChildren(next.content.cloneNode(true));
}

function restore(keys: Iterable<number>) {
  for (const key of keys) {
    const cap = caps.get(key);
    const html = originals.get(key);
    if (cap && html !== undefined) cap.innerHTML = html;
    originals.delete(key);
  }
}

function light(key: number | undefined) {
  if (key === undefined) return;
  const cap = caps.get(key);
  if (!cap) return;
  clearTimeout(fading.get(key));
  cap.dataset.found = "false";
  void cap.offsetWidth;
  cap.dataset.found = "true";
  fading.set(key, window.setTimeout(() => { cap.dataset.found = "false"; }, 1400));
}

function mark(keys: number[], pending: boolean) {
  for (const key of keys) {
    const cap = caps.get(key);
    if (cap) cap.dataset.pending = String(pending);
  }
}

function signal(keys: number[], step: string | null) {
  for (const key of keys) {
    const body = caps.get(key)?.querySelector(".cap-body");
    if (!body) continue;
    let ring = body.querySelector<SVGElement>(".key-signal");
    if (step === null) {
      ring?.remove();
      continue;
    }
    if (!ring) {
      ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      ring.setAttribute("class", "key-signal");
      ring.innerHTML = '<rect width="100%" height="100%" pathLength="1"></rect>';
      body.append(ring);
    }
    ring.dataset.step = step;
  }
}

function dock(name: keyof typeof docks | null) {
  for (const [key, element] of Object.entries(docks)) element.hidden = key !== name;
}

function enter(next: State, words: string) {
  state = next;
  stage.dataset.state = next;
  statusWords.textContent = words;
}

function reset(focus = true) {
  run += 1;
  hold(false);
  const last = demo;
  if (demo) {
    mark(DEMOS[demo].keys, false);
    signal(DEMOS[demo].keys, null);
    for (const key of DEMOS[demo].keys) delete caps.get(key)?.dataset.verified;
  }
  restore([...originals.keys()]);
  delete stage.dataset.demo;
  demo = null;
  dock("ask");
  enter("idle", "Press any key. It lights up here.");
  if (focus && last) docks.ask.querySelector<HTMLButtonElement>(`[data-demo=${last}]`)?.focus({ preventScroll: true });
}

function propose(next: Demo) {
  reset(false);
  demo = next;
  stage.dataset.demo = next;
  for (const key of DEMOS[next].keys) swap(key, next);
  mark(DEMOS[next].keys, true);
  need("#proposal-words").textContent = DEMOS[next].words;
  dock("proposal");
  enter("pending", `${DEMOS[next].keys.length === 1 ? "1 key changes" : `${DEMOS[next].keys.length} keys change`}. Not on the keyboard yet.`);
  need<HTMLButtonElement>("#apply").focus({ preventScroll: true });
}

async function apply() {
  if (!demo || state !== "pending") return;
  const mine = ++run;
  const current = demo;
  const { keys } = DEMOS[current];
  dock(null);
  mark(keys, false);
  for (const { step, words, ms } of STEPS) {
    enter("syncing", words);
    signal(keys, step);
    await wait(ms);
    if (mine !== run) return;
  }
  signal(keys, "confirmed");
  for (const key of keys) {
    const cap = caps.get(key);
    if (cap) cap.dataset.verified = "true";
  }
  enter("done", "On your Moonlander");
  dock(current === "arrows" ? "try" : "done");
  if (current === "arrows" && !coarse.matches) {
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
  }
  await wait(1600);
  if (mine !== run) return;
  for (const key of keys) delete caps.get(key)?.dataset.verified;
}

let held = false;
let used = false;
function hold(on: boolean) {
  if (on === held) return;
  held = on;
  used = false;
  touchSpace.ariaPressed = String(on);
  const arrows = [36, 37, 38, 39];
  if (on) for (const key of arrows) swap(key, "held");
  else restore(arrows);
}

function insert(text: string) {
  field.setRangeText(text, field.selectionStart, field.selectionEnd, "end");
}

function move(direction: Direction) {
  const text = field.value;
  const at = field.selectionEnd;
  if (direction === "left" || direction === "right") {
    const selected = field.selectionStart !== field.selectionEnd;
    const next = selected ? (direction === "left" ? field.selectionStart : at) : Math.min(text.length, Math.max(0, at + (direction === "left" ? -1 : 1)));
    field.setSelectionRange(next, next);
    return;
  }
  const lines = text.split("\n");
  let row = 0;
  let column = at;
  while (row < lines.length - 1 && column > (lines[row] ?? "").length) column -= (lines[row++] ?? "").length + 1;
  const target = row + (direction === "up" ? -1 : 1);
  const line = lines[target];
  if (line === undefined) return;
  const next = lines.slice(0, target).reduce((sum, each) => sum + each.length + 1, 0) + Math.min(column, line.length);
  field.setSelectionRange(next, next);
}

field.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  if (event.code === "Space") {
    event.preventDefault();
    if (!event.repeat) hold(true);
    return;
  }
  if (!held) return;
  const direction = MOVES.get(event.code);
  if (direction) {
    event.preventDefault();
    used = true;
    move(direction);
  } else if (event.key.length === 1 && !used) {
    hold(false);
    insert(" ");
  }
});
field.addEventListener("keyup", (event) => {
  if (event.code !== "Space" || !held) return;
  event.preventDefault();
  const tapped = !used;
  hold(false);
  if (tapped) insert(" ");
});
field.addEventListener("blur", () => {
  if (!coarse.matches) hold(false);
});

touchSpace.addEventListener("click", () => {
  hold(!held);
  light(61);
});
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-touch]")) {
  button.addEventListener("click", () => {
    const code = button.dataset.touch ?? "";
    const direction = MOVES.get(code);
    light(KEYS.get(code));
    if (held && direction) move(direction);
    else insert(code.slice(3).toLowerCase());
    field.focus({ preventScroll: true });
  });
}

document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.repeat) return;
  light(demo === "backspace" && event.code === "Backspace" ? 70 : demo === "backspace" && event.code === "F12" ? 28 : KEYS.get(event.code));
});
stage.addEventListener("click", (event) => {
  const cap = event.target instanceof Element ? event.target.closest<HTMLElement>("button.cap") : null;
  if (cap) light(Number(cap.dataset.keyIndex));
});
for (const next of ["arrows", "backspace"] as const) {
  need(`.ask[data-demo=${next}]`).addEventListener("click", () => propose(next));
}
need("#not-this").addEventListener("click", () => reset());
need("#apply").addEventListener("click", () => void apply());
for (const button of document.querySelectorAll(".again")) button.addEventListener("click", () => reset());

async function typeName() {
  if (calm.matches || scrollY > 200) return;
  await wait(700);
  for (const code of ["KeyK", "KeyE", "KeyY", "KeyL", "KeyO", "KeyO", "KeyM"]) {
    if (state !== "idle") return;
    light(KEYS.get(code));
    await wait(170);
  }
}
void typeName();
