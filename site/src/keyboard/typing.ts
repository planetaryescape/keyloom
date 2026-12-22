export type Press = { code: string; char: string; down: number; up: number; deletes: number };
export type Token = { text: string; kind: "typed" | "changed" | "shortcut" | "lost" };
export type Reading = { tokens: Token[]; misfires: number };

type Mod = "ctrl" | "opt" | "cmd" | "shift";
const HOME_ROW: Readonly<Record<string, Mod>> = {
  KeyA: "ctrl", KeyS: "opt", KeyD: "cmd", KeyF: "shift", KeyJ: "shift", KeyK: "cmd", KeyL: "opt", Semicolon: "ctrl",
};
const SIGNS: Readonly<Record<Mod, string>> = { ctrl: "⌃", opt: "⌥", cmd: "⌘", shift: "⇧" };
const OPTION_CHARS: Readonly<Record<string, string>> = {
  a: "å", b: "∫", c: "ç", d: "∂", e: "´", f: "ƒ", g: "©", h: "˙", i: "ˆ", j: "∆", k: "˚", l: "¬", m: "µ", n: "˜", o: "ø", p: "π", q: "œ",
  r: "®", s: "ß", t: "†", u: "¨", v: "√", w: "∑", x: "≈", y: "¥", z: "Ω", ",": "≤", ".": "≥", "/": "÷", "'": "æ", ";": "…",
};

export const isHomeRow = (press: Press) => press.code in HOME_ROW;
const length = (press: Press) => press.up - press.down;

function modified(char: string, mods: ReadonlySet<Mod>): Token {
  if (mods.size === 0) return { text: char, kind: "typed" };
  if (mods.has("cmd") || mods.has("ctrl")) {
    const signs = (["ctrl", "opt", "shift", "cmd"] as const).filter((mod) => mods.has(mod)).map((mod) => SIGNS[mod]).join("");
    return { text: `${signs}${char === " " ? "space" : char.toUpperCase()}`, kind: "shortcut" };
  }
  const base = mods.has("opt") ? (OPTION_CHARS[char.toLowerCase()] ?? char) : char;
  const text = mods.has("shift") ? base.toUpperCase() : base;
  return { text, kind: text === char ? "typed" : "changed" };
}

export function read(presses: readonly Press[], limit: number): Reading {
  const tokens: { token: Token; misfired: boolean }[] = [];
  const holds: { mod: Mod; down: number; up: number }[] = [];
  for (const press of presses) {
    if (press.code === "Backspace") {
      tokens.length = Math.max(0, tokens.length - Math.max(1, press.deletes));
      continue;
    }
    if (press.char === "") continue;
    const active = new Set(holds.filter(({ down, up }) => down < press.down && press.down < up).map(({ mod }) => mod));
    const mod = HOME_ROW[press.code];
    if (mod !== undefined && length(press) >= limit) {
      holds.push({ mod, down: press.down, up: press.up });
      tokens.push({ token: { text: press.char, kind: "lost" }, misfired: true });
      continue;
    }
    tokens.push({ token: modified(press.char, active), misfired: false });
  }
  return { tokens: tokens.map(({ token }) => token), misfires: tokens.filter(({ misfired }) => misfired).length };
}

export function longestHold(presses: readonly Press[]): Press | null {
  const { kept } = survivors(presses);
  return kept.filter(isHomeRow).reduce<Press | null>((longest, press) => (longest === null || length(press) > length(longest) ? press : longest), null);
}

export function survivors(presses: readonly Press[]): { kept: Press[]; trips: number } {
  const kept: Press[] = [];
  let trips = 0;
  let previous = "";
  for (const press of presses) {
    if (press.code === "Backspace") {
      kept.length = Math.max(0, kept.length - Math.max(1, press.deletes));
      if (previous !== "Backspace") trips += 1;
    } else if (press.char !== "") kept.push(press);
    previous = press.code;
  }
  return { kept, trips };
}

export const holdLength = length;

const PACE = 78;
const HOLDS = [92, 104, 81, 118, 97, 88, 126, 101, 84, 110];
const SLOW: Readonly<Record<string, number>> = { k: 146, d: 172, s: 214 };

export function example(steps: readonly string[]): Press[] {
  const presses: Press[] = [];
  let at = 0;
  let text = "";
  const press = (code: string, char: string, deletes: number) => {
    const index = presses.length;
    presses.push({ code, char, deletes, down: at, up: at + (SLOW[char] ?? HOLDS[index % HOLDS.length] ?? PACE) });
    at += PACE + ((index * 37) % 41);
  };
  for (const step of steps) {
    let shared = 0;
    while (shared < step.length && step[shared] === text[shared]) shared += 1;
    for (let left = text.length; left > shared; left -= 1) press("Backspace", "", 1);
    for (const char of step.slice(shared)) press(codeFor(char), char, 0);
    text = step;
  }
  return presses;
}

const PUNCTUATION: Readonly<Record<string, string>> = { " ": "Space", ",": "Comma", ".": "Period", "/": "Slash", ";": "Semicolon", "'": "Quote", "’": "Quote", "-": "Minus" };

export function codeFor(char: string): string {
  return /^[a-z]$/i.test(char) ? `Key${char.toUpperCase()}` : (PUNCTUATION[char] ?? "");
}
