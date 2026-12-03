import type { BoardDefinition, GeometryKey } from "../../boards/schema.ts";
import { GAP } from "./canvas.ts";
import { rotatedCorners, type Bounds } from "./geometry.ts";
import { PHONE_TARGET_PX } from "./phone-halves.ts";

/** A box on the drawn board, in px from the board's top-left. */
export interface PxBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Keys too small to tap one by one that touch each other, and the one target they share on a touch screen (D-687). */
export interface TouchGroup {
  /** Key positions, top to bottom, then left to right. */
  keys: number[];
  /** The target: the keys' drawn union, grown about its centre to at least 24 px a side. */
  box: PxBox;
}

const TOUCH_EPSILON = 0.01;

/** The space a key's cap leaves around it, in key units: none for a flat control (Keyboard's `gap`). */
export function capGap(display: BoardDefinition["display"] | undefined, index: number): number {
  return display?.keyShapes?.[String(index)]?.profile === "flat" ? 0 : GAP;
}

function extent(key: GeometryKey): { minX: number; minY: number; maxX: number; maxY: number } {
  const corners = rotatedCorners(key);
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

/**
 * The shared targets on a touch screen: keys drawn under 24 px on a side (WCAG 2.2 SC 2.5.8) that touch another such key join it, and
 * each joined set covers its union, at least 24 by 24 px. A small key with no small neighbour keeps its own target. `visible` is the half on
 * show, or null for the whole board.
 */
export function touchGroups(
  keys: readonly GeometryKey[],
  canvas: Bounds,
  unit: number,
  display: BoardDefinition["display"] | undefined,
  visible: ReadonlySet<number> | null,
): TouchGroup[] {
  const small = keys.flatMap((key, index) => {
    if (visible !== null && !visible.has(index)) return [];
    const gap = capGap(display, index);
    return Math.min(key.w - gap, key.h - gap) * unit < PHONE_TARGET_PX ? [index] : [];
  });
  const boxes = new Map(small.map((index) => [index, extent(keys[index] as GeometryKey)]));
  const touches = (a: number, b: number) => {
    const p = boxes.get(a);
    const q = boxes.get(b);
    if (p === undefined || q === undefined) return false;
    return p.minX <= q.maxX + TOUCH_EPSILON && q.minX <= p.maxX + TOUCH_EPSILON && p.minY <= q.maxY + TOUCH_EPSILON && q.minY <= p.maxY + TOUCH_EPSILON;
  };
  const seen = new Set<number>();
  const groups: TouchGroup[] = [];
  for (const start of small) {
    if (seen.has(start)) continue;
    const members = [start];
    seen.add(start);
    for (let i = 0; i < members.length; i++) {
      for (const other of small) {
        if (!seen.has(other) && touches(members[i] as number, other)) {
          seen.add(other);
          members.push(other);
        }
      }
    }
    if (members.length < 2) continue;
    const drawn = members.map((index) => {
      const box = boxes.get(index) as { minX: number; minY: number; maxX: number; maxY: number };
      const inset = capGap(display, index) / 2;
      return { minX: box.minX + inset, minY: box.minY + inset, maxX: box.maxX - inset, maxY: box.maxY - inset };
    });
    const minX = (Math.min(...drawn.map((b) => b.minX)) - canvas.minX) * unit;
    const minY = (Math.min(...drawn.map((b) => b.minY)) - canvas.minY) * unit;
    const maxX = (Math.max(...drawn.map((b) => b.maxX)) - canvas.minX) * unit;
    const maxY = (Math.max(...drawn.map((b) => b.maxY)) - canvas.minY) * unit;
    const width = Math.max(PHONE_TARGET_PX, maxX - minX);
    const height = Math.max(PHONE_TARGET_PX, maxY - minY);
    const order = (index: number) => boxes.get(index) as { minX: number; minY: number };
    members.sort((a, b) => order(a).minY - order(b).minY || order(a).minX - order(b).minX);
    groups.push({ keys: members, box: { left: (minX + maxX - width) / 2, top: (minY + maxY - height) / 2, width, height } });
  }
  return groups;
}
