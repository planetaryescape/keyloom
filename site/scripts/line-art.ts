import type { BoardDefinition, GeometryKey } from "../../src/boards/schema.ts";
import { type CasePart, caseBounds, caseParts, roundedPath } from "../../src/web/keyboard/case-shape.ts";
import { type Point, applyDisplayRotation, boardBounds, keyCenter, rotatedCorners } from "../../src/web/keyboard/geometry.ts";
import type { Cap, Dot } from "../src/keyboard/types.ts";

export type LineBoard = { keys: readonly GeometryKey[]; hands: BoardDefinition["hands"]; display?: BoardDefinition["display"] };
export type Drawing = { width: number; height: number; svg: string };

const MARGIN = 0.12;
const CAP = { side: 0.045, top: 0.045, bottom: 0.045, radius: 0.14 };
const round = (value: number) => Number(value.toFixed(2));
const short = (d: string) => d.replace(/-?\d+\.\d+/g, (value) => String(round(Number(value))));

type Inset = typeof CAP;
type Contour = ReadonlyArray<readonly [number, number]>;

const middle = (key: GeometryKey): Point => {
  const { x, y } = keyCenter(key, { minX: 0, minY: 0, width: 0, height: 0 });
  return { x: round(x), y: round(y) };
};

function capCorners(key: GeometryKey, contour: Contour | undefined, inset: Inset): Point[] {
  const box = { ...key, x: key.x + inset.side, y: key.y + inset.top, w: key.w - 2 * inset.side, h: key.h - inset.top - inset.bottom };
  if (contour === undefined) return rotatedCorners(box);
  return contour.flatMap(([u, v]) => rotatedCorners({ ...box, x: box.x + u * box.w, y: box.y + v * box.h, w: 0, h: 0 }).slice(0, 1));
}

function circle(key: GeometryKey, scale: number): string {
  const { x, y } = middle(key);
  const r = round((key.w / 2) * scale);
  return `M${round(x - r)},${y} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0 Z`;
}

function capPath(key: GeometryKey, position: number, display: BoardDefinition["display"]): string {
  const special = display?.keyShapes?.[String(position)];
  return special?.kind === "rotary-encoder" ? circle(key, 0.92) : roundedPath(capCorners(key, special?.outline, CAP), CAP.radius);
}

const LOOSE = new Set<CasePart["kind"]>(["well", "grille", "knurl"]);

export function caseLines(parts: readonly CasePart[]): string {
  return parts.map(({ kind, d }) => `<path class="line-${LOOSE.has(kind) ? "fine" : kind === "hole" || kind === "bolt" ? "solid" : "case"}" d="${short(d)}"/>`).join("");
}

const HALVES_APART = 1;

export function parted(board: LineBoard): LineBoard {
  const parts = caseParts(applyDisplayRotation(board.keys, board.display), board.hands, board.display);
  const left = caseBounds(parts.filter((part) => part.hand === "left"));
  const right = caseBounds(parts.filter((part) => part.hand === "right"));
  if (left === null || right === null || right.minX - left.maxX >= HALVES_APART) return board;
  const dx = HALVES_APART - (right.minX - left.maxX);
  return { ...board, display: { ...board.display, shift: [...(board.display?.shift ?? []), { positions: [...board.hands.right], dx }] } };
}

export function boardShape(board: LineBoard): { box: [number, number, number, number]; body: string; caps: Cap[] } {
  const keys = applyDisplayRotation(board.keys, board.display);
  const parts = caseParts(keys, board.hands, board.display);
  const own = boardBounds(keys);
  const drawn = caseBounds(parts) ?? { minX: own.minX, minY: own.minY, maxX: own.minX, maxY: own.minY };
  const minX = Math.min(own.minX, drawn.minX) - MARGIN;
  const minY = Math.min(own.minY, drawn.minY) - MARGIN;
  const maxX = Math.max(own.minX + own.width, drawn.maxX) + MARGIN;
  const maxY = Math.max(own.minY + own.height, drawn.maxY) + MARGIN;
  return {
    box: [round(minX), round(minY), round(maxX - minX), round(maxY - minY)],
    body: caseLines(parts),
    caps: keys.map((key, position) => {
      const { x, y } = middle(key);
      return { at: [x, y], outline: capCorners(key, board.display?.keyShapes?.[String(position)]?.outline, CAP).map((point): Dot => [round(point.x), round(point.y)]) };
    }),
  };
}

export function drawLines(board: LineBoard): Drawing {
  const { box, body } = boardShape(board);
  const caps = applyDisplayRotation(board.keys, board.display).map((key, position) => capPath(key, position, board.display)).join("");
  return {
    width: box[2], height: box[3],
    svg: `<svg class="line-board" viewBox="${box.join(" ")}" aria-hidden="true">${body}<path class="line-cap" d="${short(caps)}"/></svg>`,
  };
}
