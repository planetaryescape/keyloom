import type { Dot } from "./types.ts";

export const FINGERS = [
  "left-pinky", "left-ring", "left-middle", "left-index", "left-thumb",
  "right-thumb", "right-index", "right-middle", "right-ring", "right-pinky",
] as const;
export type Finger = (typeof FINGERS)[number];
export const colourOf = (finger: string) => finger.replace(/^(?:left|right)-/, "");

const f = (value: number) => Number(value.toFixed(1));
const length = ([ax, ay]: Dot, [bx, by]: Dot) => Math.hypot(bx - ax, by - ay);
const toward = (from: Dot, to: Dot, distance: number): Dot => {
  const whole = length(from, to) || 1;
  return [from[0] + ((to[0] - from[0]) * distance) / whole, from[1] + ((to[1] - from[1]) * distance) / whole];
};

export function rounded(points: readonly Dot[], radii: readonly number[]): string {
  const corners = points.slice(1, -1);
  const sides = points.slice(1).map((point, index) => length(points[index] ?? point, point));
  const wanted = corners.map((_, index) => radii[index] ?? 0);
  const fits = corners.map((_, index) => {
    const before = (wanted[index - 1] ?? 0) + (wanted[index] ?? 0);
    const after = (wanted[index] ?? 0) + (wanted[index + 1] ?? 0);
    return Math.max(0, (wanted[index] ?? 0) * Math.min(1, (sides[index] ?? 0) / (before || 1), (sides[index + 1] ?? 0) / (after || 1)));
  });
  const [start, end] = [points[0], points.at(-1)];
  if (start === undefined || end === undefined) return "";
  const bends = corners.map((corner, index) => {
    const [before, after, radius] = [points[index] ?? corner, points[index + 2] ?? corner, fits[index] ?? 0];
    const [enter, leave] = [toward(corner, before, radius), toward(corner, after, radius)];
    const turn = (corner[0] - before[0]) * (after[1] - corner[1]) - (corner[1] - before[1]) * (after[0] - corner[0]);
    return `L${f(enter[0])} ${f(enter[1])}A${f(radius)} ${f(radius)} 0 0 ${turn > 0 ? 1 : 0} ${f(leave[0])} ${f(leave[1])}`;
  });
  return `M${f(start[0])} ${f(start[1])}${bends.join("")}L${f(end[0])} ${f(end[1])}`;
}

export type Rig = { edge: number; column: number | null; top: number; lane: number; gap: number; bend: number };

export function fingerLine(index: number, tip: Dot, rig: Rig): string {
  const { edge, column, top, lane, gap, bend } = rig;
  const across = lane + index * gap;
  if (column === null) return rounded([[edge, across], [tip[0], across], tip], [bend]);
  const [x, y] = [column + index * gap, top + index * gap];
  return rounded([[edge, y], [x, y], [x, across], [tip[0], across], tip], [bend + (FINGERS.length - 1 - index) * gap, bend + index * gap, bend]);
}

export const STRANDS = 24;

export function around(outline: readonly Dot[], count = STRANDS): Dot[] {
  const sides = outline.map((point, index) => length(point, outline[(index + 1) % outline.length] ?? point));
  const whole = sides.reduce((sum, side) => sum + side, 0);
  let [side, passed] = [0, 0];
  return Array.from({ length: count }, (_, index) => {
    const at = (whole * index) / count;
    while (side < sides.length - 1 && passed + (sides[side] ?? 0) <= at) {
      passed += sides[side] ?? 0;
      side += 1;
    }
    const from = outline[side] ?? [0, 0];
    return toward(from, outline[(side + 1) % outline.length] ?? from, at - passed);
  });
}

const u = (value: number) => Number(value.toFixed(3));
const TWIST = 0.21;
const TWIST_AGAIN = 0.13;

export function strung(a: readonly Dot[], b: readonly Dot[], turn: number, reached = 1): string {
  const shift = Math.round(a.length * (TWIST + TWIST_AGAIN * turn));
  return a.map(([x, y], index) => {
    const [toX, toY] = b[(index + shift) % b.length] ?? [x, y];
    return `M${u(x)} ${u(y)}L${u(x + (toX - x) * reached)} ${u(y + (toY - y) * reached)}`;
  }).join("");
}
