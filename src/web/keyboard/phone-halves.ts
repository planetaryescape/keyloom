import { isOnePiece } from "../../boards/one-piece.ts";
import { positionHalves } from "../../boards/position-halves.ts";
import type { BoardDefinition, GeometryKey } from "../../boards/schema.ts";
import { GAP, canvasAround } from "./canvas.ts";
import { caseParts } from "./case-shape.ts";
import { fitUnit } from "./useFitUnit.ts";

export const PHONE_TARGET_PX = 24;

type Hands = { left: readonly number[]; right: readonly number[] };
type Board = Pick<BoardDefinition, "display"> & { hands: Hands };

export function centreHalves(keys: readonly GeometryKey[]): Hands {
  const centre = (key: GeometryKey) => key.x + key.w / 2;
  const minX = Math.min(...keys.map((key) => key.x));
  const maxX = Math.max(...keys.map((key) => key.x + key.w));
  const middle = (minX + maxX) / 2;
  const left: number[] = [];
  const right: number[] = [];
  keys.forEach((key, position) => (centre(key) < middle ? left : right).push(position));
  return left.length === 0 || right.length === 0 ? positionHalves(keys.length) : { left, right };
}

export function smallestKeyPx(keys: readonly GeometryKey[], unit: number): number {
  return Math.min(...keys.map((key) => (Math.min(key.w, key.h) - GAP) * unit));
}

export function phoneHalves(board: Board, keys: readonly GeometryKey[], stage: { width: number; height: number }): Hands | null {
  if (!isOnePiece(board, keys)) return board.hands;
  if (stage.width <= 0 || keys.length === 0) return null;
  const canvas = canvasAround(keys, caseParts(keys, board.hands, board.display, null));
  const { unit } = fitUnit(canvas, stage, 0);
  return smallestKeyPx(keys, unit) >= PHONE_TARGET_PX ? null : centreHalves(keys);
}
