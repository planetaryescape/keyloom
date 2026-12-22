import type { BoardDefinition, GeometryKey } from "../../src/boards/schema.ts";
import { type CasePart, caseBounds, caseParts, roundedPath } from "../../src/web/keyboard/case-shape.ts";
import { type Point, applyDisplayRotation, boardBounds, keyCenter, rotatedCorners } from "../../src/web/keyboard/geometry.ts";

export type LineBoard = { keys: readonly GeometryKey[]; hands: BoardDefinition["hands"]; display?: BoardDefinition["display"] };
export type Drawing = { width: number; height: number; svg: string };

const MARGIN = 0.12;
const CAP = { side: 0.045, top: 0.045, bottom: 0.045, radius: 0.14 };
const DISH = { side: 0.14, top: 0.1, bottom: 0.24, radius: 0.12 };
const round = (value: number) => Number(value.toFixed(2));
const short = (d: string) => d.replace(/-?\d+\.\d+/g, (value) => String(round(Number(value))));

type Inset = typeof CAP;
type CapLines = { cap: string; dish: string };
type Contour = ReadonlyArray<readonly [number, number]>;

const middle = (key: GeometryKey): Point => {
  const { x, y } = keyCenter(key, { minX: 0, minY: 0, width: 0, height: 0 });
  return { x: round(x), y: round(y) };
};

function outline(key: GeometryKey, contour: Contour | undefined, inset: Inset): string {
  const box = { ...key, x: key.x + inset.side, y: key.y + inset.top, w: key.w - 2 * inset.side, h: key.h - inset.top - inset.bottom };
  if (contour === undefined) return roundedPath(rotatedCorners(box), inset.radius);
  return roundedPath(contour.flatMap(([u, v]) => rotatedCorners({ ...box, x: box.x + u * box.w, y: box.y + v * box.h, w: 0, h: 0 }).slice(0, 1)), inset.radius);
}

function circle(key: GeometryKey, scale: number): string {
  const { x, y } = middle(key);
  const r = round((key.w / 2) * scale);
  return `M${round(x - r)},${y} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0 Z`;
}

function capLines(key: GeometryKey, position: number, display: BoardDefinition["display"]): CapLines {
  const special = display?.keyShapes?.[String(position)];
  if (special?.kind === "rotary-encoder") return { cap: circle(key, 0.92), dish: circle(key, 0.62) };
  const flat = special?.profile === "flat" || display?.surface === "deck";
  return { cap: outline(key, special?.outline, CAP), dish: flat ? "" : outline(key, special?.outline, DISH) };
}

const LOOSE = new Set<CasePart["kind"]>(["well", "grille", "knurl"]);

export function caseLines(parts: readonly CasePart[]): string {
  return parts.map(({ kind, d }) => `<path class="line-${LOOSE.has(kind) ? "fine" : kind === "hole" || kind === "bolt" ? "solid" : "case"}" d="${short(d)}"/>`).join("");
}

function callout({ x, y }: Point, height: number, bottom: number, cap: string, text: string): string {
  return `<path class="line-lead" d="M${x},${round(y + height / 2)} V${round(bottom)}"/><path class="line-mark" d="${short(cap)}"/><text class="line-text" x="${x}" y="${y}" dy="0.35em">${text}</text>`;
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

export function drawLines(board: LineBoard, options: { mark?: { position: number; text: string }; frame?: { width: number; height: number }; dishes?: boolean } = {}): Drawing {
  const { mark, frame } = options;
  const keys = applyDisplayRotation(board.keys, board.display);
  const parts = caseParts(keys, board.hands, board.display);
  const own = boardBounds(keys);
  const drawn = caseBounds(parts) ?? { minX: own.minX, minY: own.minY, maxX: own.minX, maxY: own.minY };
  const box = {
    minX: Math.min(own.minX, drawn.minX) - MARGIN, minY: Math.min(own.minY, drawn.minY) - MARGIN,
    maxX: Math.max(own.minX + own.width, drawn.maxX) + MARGIN, maxY: Math.max(own.minY + own.height, drawn.maxY) + MARGIN,
  };
  if (frame) {
    const x = (frame.width - (box.maxX - box.minX)) / 2;
    const y = (frame.height - (box.maxY - box.minY)) / 2;
    if (x < 0 || y < 0) throw new Error(`a ${box.maxX - box.minX} by ${box.maxY - box.minY} board doesn't fit its frame`);
    box.minX -= x;
    box.maxX += x;
    box.minY -= y;
    box.maxY += y;
  }
  const lines = keys.map((key, position) => capLines(key, position, board.display));
  const caps = lines.map(({ cap }) => cap).join("");
  const dishes = options.dishes === false ? "" : lines.map(({ dish }) => dish).join("");
  const key = mark && keys[mark.position];
  const marked = mark && key ? callout(middle(key), key.h, box.maxY, lines[mark.position]?.cap ?? "", mark.text) : "";
  const width = round(box.maxX - box.minX);
  const height = round(box.maxY - box.minY);
  return {
    width, height,
    svg: `<svg class="line-board" viewBox="${round(box.minX)} ${round(box.minY)} ${width} ${height}" aria-hidden="true">${caseLines(parts)}<path class="line-cap" d="${short(caps)}"/>${dishes === "" ? "" : `<path class="line-dish" d="${short(dishes)}"/>`}${marked}</svg>`,
  };
}
