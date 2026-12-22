import type { Board, Dot, Key } from "./types.ts";
import type { Press } from "./typing.ts";

export type Place = { home: string } | { code: string };
export type Stitch = { from: Place; to: Place; turn: number; finger: string; backspace: boolean };
export type Fingers = Readonly<Record<string, string>>;

export const HOMES: Readonly<Record<string, string>> = {
  "left-pinky": "KeyA", "left-ring": "KeyS", "left-middle": "KeyD", "left-index": "KeyF",
  "right-index": "KeyJ", "right-middle": "KeyK", "right-ring": "KeyL", "right-pinky": "Semicolon",
};
const CM_PER_KEY = 1.9;
const FOLLOWED = /^(?:Key[A-Z]|Backspace|Comma|Period|Slash|Semicolon|Quote)$/;

export function fingersOf(board: Board): Fingers {
  return Object.fromEntries(board.keys.filter((key) => key.code !== "" && key.code !== "Backspace").map((key) => [key.code, key.finger]));
}

export const fingerFor = (code: string, fingers: Fingers, fixed: boolean) =>
  code === "Backspace" ? (fixed ? "right-thumb" : "right-pinky") : (fingers[code] ?? "");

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
    stitches.push({ from, to, turn, finger, backspace: [from, to].some((place) => "code" in place && place.code === "Backspace") });
  };
  const goHome = () => {
    if (at !== null && "code" in at) add(at, { home: finger });
    at = null;
  };
  for (const { code } of presses) {
    const next = fingerFor(code, fingers, fixed);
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

export function out(presses: readonly Press[], fingers: Fingers, fixed: boolean): { finger: string; place: Place } | null {
  const last = presses.at(-1);
  if (last === undefined) return null;
  const finger = fingerFor(last.code, fingers, fixed);
  if (finger === "" || !FOLLOWED.test(last.code) || HOMES[finger] === last.code) return null;
  return { finger, place: { code: last.code } };
}

export const alike = (a: Stitch, b: Stitch) => same(a.from, b.from) && same(a.to, b.to) && a.turn === b.turn;

export type Finder = (place: Place) => Dot | null;

const SPACE_BAR = 3;
export const isBar = (key: Key) => Math.max(...key.outline.map(([x]) => x)) - Math.min(...key.outline.map(([x]) => x)) > SPACE_BAR;

function thumbHome(board: Board, hand: "left" | "right"): Dot | null {
  const space = board.keys.find((key) => key.code === "Space" && (isBar(key) || key.finger === `${hand}-thumb`));
  if (space !== undefined) {
    const xs = space.outline.map(([x]) => x);
    const [low, high] = [Math.min(...xs), Math.max(...xs)];
    return isBar(space) ? [low + (high - low) * (hand === "left" ? 0.3 : 0.7), space.at[1]] : space.at;
  }
  const thumbs = board.keys.filter((key) => key.finger === `${hand}-thumb`).sort((a, b) => a.at[0] - b.at[0]);
  return (thumbs.find((key) => key.code === "Backspace") ?? thumbs[Math.floor(thumbs.length / 2)])?.at ?? null;
}

export const isLittleFingerBackspace = (key: Key) => key.code === "Backspace" && key.finger === "right-pinky";

export function finder(board: Board, fixed: boolean): Finder {
  const dots = new Map<string, Dot>();
  for (const key of board.keys) {
    if (key.code === "" || dots.has(key.code)) continue;
    if (key.code === "Backspace" && fixed === isLittleFingerBackspace(key)) continue;
    dots.set(key.code, key.at);
  }
  const thumbs = { "left-thumb": thumbHome(board, "left"), "right-thumb": thumbHome(board, "right") };
  return (place) => {
    if ("code" in place) return dots.get(place.code) ?? null;
    if (place.home === "left-thumb" || place.home === "right-thumb") return thumbs[place.home];
    return dots.get(HOMES[place.home] ?? "") ?? null;
  };
}

export function centimetres(stitches: readonly Stitch[], find: Finder): number {
  return CM_PER_KEY * stitches.reduce((sum, { from, to }) => {
    const [a, b] = [find(from), find(to)];
    return a === null || b === null ? sum : sum + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }, 0);
}

export const inWords = (cm: number) => (cm >= 100 ? `${(cm / 100).toFixed(2)} m` : `${Math.round(cm)} cm`);
