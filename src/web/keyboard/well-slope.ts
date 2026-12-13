import type { GeometryKey } from "../../boards/schema.ts";

export function wellSlopes(keys: readonly GeometryKey[]): number[] {
  const columns = new Map<number, { back: number; front: number }>();
  for (const key of keys) {
    if (key.r !== 0) continue;
    const x = key.x + key.w / 2;
    const y = key.y + key.h / 2;
    const column = columns.get(x);
    if (!column) columns.set(x, { back: y, front: y });
    else {
      column.back = Math.min(column.back, y);
      column.front = Math.max(column.front, y);
    }
  }
  return keys.map((key) => {
    const column = columns.get(key.x + key.w / 2);
    if (key.r !== 0 || !column || column.front === column.back) return 0;
    return 2 * (key.y + key.h / 2 - column.back) / (column.front - column.back) - 1;
  });
}
