import type { BoardDefinition, GeometryKey } from "../../boards/schema.ts";
import { GAP } from "../keyboard/canvas.ts";
import { corner, roundedPath } from "../keyboard/case-shape.ts";
import type { Point } from "../keyboard/geometry.ts";

type Display = BoardDefinition["display"];
export type Anchor = Point & { points: Point[]; radius: number };

const square = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
const dial = Array.from({ length: 32 }, (_, i) => {
  const a = i * Math.PI / 16;
  return [(1 + Math.cos(a)) / 2, (1 + Math.sin(a)) / 2] as const;
});

export function capEdge(center: Point, key: GeometryKey, display: Display, position: number, unit: number, lift: number, scale: number): Anchor {
  const shape = display?.keyShapes?.[String(position)];
  const angle = key.r * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x = center.x - lift * unit * sin;
  const y = center.y + lift * unit * cos;
  const gap = shape?.profile === "flat" ? 0 : GAP;
  const w = (key.w - gap) * unit * scale;
  const h = (key.h - gap) * unit * scale;
  const outline = shape?.outline ?? (shape?.kind === "rotary-encoder" ? dial : square);
  const points = outline.map(([u, v]) => ({
    x: x + (u - 0.5) * w * cos - (v - 0.5) * h * sin,
    y: y + (u - 0.5) * w * sin + (v - 0.5) * h * cos,
  }));
  const round = display?.surface === "deck" ? 0.1 : display?.surface === "wells" ? 0.09 : display?.surface === "choc" ? 0.115 : 0.13;
  return { x, y, points, radius: outline === dial ? 0 : round * unit * scale };
}

export const maskFor = (key: Anchor) => roundedPath(key.points, key.radius);

export function endOnEdge(key: Anchor, from: Point): Point {
  const dx = from.x - key.x;
  const dy = from.y - key.y;
  let reach = 0;
  const cross = (a: Point, b: Point) => {
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const det = dx * vy - dy * vx;
    if (det === 0) return;
    const along = ((a.x - key.x) * dy - (a.y - key.y) * dx) / det;
    if (along < -1e-8 || along > 1 + 1e-8) return;
    reach = Math.max(reach, ((a.x - key.x) * vy - (a.y - key.y) * vx) / det);
  };
  key.points.forEach((point, i, points) => {
    const previous = points.at(i - 1) ?? point;
    const next = points[(i + 1) % points.length] ?? point;
    const a = corner(point, previous, key.radius);
    const b = corner(point, next, key.radius);
    cross(corner(previous, point, key.radius), a);
    if (key.radius === 0) return;
    let last = a;
    for (let j = 1; j <= 4; j++) {
      const t = j / 4;
      const s = 1 - t;
      const at = { x: s * s * a.x + 2 * s * t * point.x + t * t * b.x, y: s * s * a.y + 2 * s * t * point.y + t * t * b.y };
      cross(last, at);
      last = at;
    }
  });
  return { x: key.x + dx * reach, y: key.y + dy * reach };
}
