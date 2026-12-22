import type { Board, Dot, Key } from "./types.ts";
import type { Press } from "./typing.ts";

export type Place = { home: string } | { code: string };
export type Stitch = { from: Place; to: Place; turn: number; backspace: boolean };
export type Fingers = Readonly<Record<string, string>>;

const HOMES: Readonly<Record<string, string>> = {
  "left-pinky": "KeyA", "left-ring": "KeyS", "left-middle": "KeyD", "left-index": "KeyF",
  "right-index": "KeyJ", "right-middle": "KeyK", "right-ring": "KeyL", "right-pinky": "Semicolon",
};
const CM_PER_KEY = 1.9;
const FOLLOWED = /^(?:Key[A-Z]|Backspace|Comma|Period|Slash|Semicolon|Quote)$/;

export function fingersOf(board: Board): Fingers {
  return Object.fromEntries(board.keys.filter((key) => key.code !== "" && key.code !== "Backspace").map((key) => [key.code, key.finger]));
}

const same = (a: Place, b: Place) => ("home" in a ? "home" in b && a.home === b.home : "code" in b && a.code === b.code);
const label = (place: Place) => ("home" in place ? place.home : place.code);

export function stitch(presses: readonly Press[], fingers: Fingers, fixed: boolean, settled = true): Stitch[] {
  const stitches: Stitch[] = [];
  const seen = new Map<string, number>();
  let finger = "";
  let at: Place | null = null;
  const add = (from: Place, to: Place) => {
    const pair = [label(from), label(to)].sort().join(" ");
    const turn = seen.get(pair) ?? 0;
    seen.set(pair, turn + 1);
    stitches.push({ from, to, turn, backspace: [from, to].some((place) => "code" in place && place.code === "Backspace") });
  };
  const goHome = () => {
    if (at !== null && "code" in at) add(at, { home: finger });
    at = null;
  };
  for (const { code } of presses) {
    const next = code === "Backspace" ? (fixed ? "right-thumb" : "right-pinky") : (fingers[code] ?? "");
    if (next !== finger) goHome();
    finger = next;
    if (!FOLLOWED.test(code) || next === "") continue;
    const from: Place = at ?? { home: finger };
    const to: Place = HOMES[finger] === code ? { home: finger } : { code };
    if (!same(from, to)) add(from, to);
    at = to;
  }
  if (settled) goHome();
  return stitches;
}

export const alike = (a: Stitch, b: Stitch) => same(a.from, b.from) && same(a.to, b.to) && a.turn === b.turn;

export type Finder = (place: Place) => Dot | null;

function thumbHome(board: Board): Dot | null {
  const thumbs = board.keys.filter((key) => key.finger === "right-thumb");
  const space = thumbs.find((key) => key.code === "Space");
  if (space === undefined) return thumbs.find((key) => key.code === "Backspace")?.at ?? null;
  const xs = space.outline.map(([x]) => x);
  const width = Math.max(...xs) - Math.min(...xs);
  return width > 3 ? [Math.min(...xs) + width * 0.7, space.at[1]] : space.at;
}

export const isLittleFingerBackspace = (key: Key) => key.code === "Backspace" && key.finger === "right-pinky";

export function finder(board: Board, fixed: boolean): Finder {
  const dots = new Map<string, Dot>();
  for (const key of board.keys) {
    if (key.code === "" || dots.has(key.code)) continue;
    if (key.code === "Backspace" && fixed === isLittleFingerBackspace(key)) continue;
    dots.set(key.code, key.at);
  }
  const thumb = thumbHome(board);
  return (place) => {
    if ("code" in place) return dots.get(place.code) ?? null;
    if (place.home === "right-thumb") return thumb;
    return dots.get(HOMES[place.home] ?? "") ?? null;
  };
}

export function centimetres(stitches: readonly Stitch[], find: Finder): number {
  return CM_PER_KEY * stitches.reduce((sum, { from, to }) => {
    const [a, b] = [find(from), find(to)];
    return a === null || b === null ? sum : sum + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }, 0);
}

const f = (value: number) => Number(value.toFixed(3));

export function curve(a: Dot, b: Dot, turn: number): string {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const bow = (turn % 2 === 0 ? 1 : -1) * Math.min(0.4, 0.07 + 0.045 * turn);
  return `M${f(a[0])},${f(a[1])}Q${f(a[0] + dx / 2 - dy * bow)},${f(a[1] + dy / 2 + dx * bow)} ${f(b[0])},${f(b[1])}`;
}

export const inWords = (cm: number) => (cm >= 100 ? `${(cm / 100).toFixed(2)} m` : `${Math.round(cm)} cm`);
