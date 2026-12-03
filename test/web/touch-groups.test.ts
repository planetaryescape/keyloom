import { describe, expect, test } from "bun:test";
import { listBoards } from "../../src/boards/registry.ts";
import { canvasAround } from "../../src/web/keyboard/canvas.ts";
import { caseParts } from "../../src/web/keyboard/case-shape.ts";
import { applyDisplayRotation } from "../../src/web/keyboard/geometry.ts";
import { PHONE_TARGET_PX, phoneHalves } from "../../src/web/keyboard/phone-halves.ts";
import { touchGroups } from "../../src/web/keyboard/touch-groups.ts";
import { MIN_UNIT, fitUnit } from "../../src/web/keyboard/useFitUnit.ts";

const PHONE_STAGE = { width: 366, height: 592 };

function phoneGroups(id: string) {
  const board = listBoards().find((b) => b.definition.id === id);
  if (board === undefined) throw new Error(`no board ${id}`);
  const d = board.definition;
  const keys = applyDisplayRotation(board.geometry.keys, d.display);
  const hands = phoneHalves(d, keys, PHONE_STAGE);
  const views = hands === null ? [null] : (["left", "right"] as const);
  return views.flatMap((half) => {
    const visible = half === null || hands === null ? null : new Set(hands[half]);
    const shown = visible === null ? keys : keys.filter((_, p) => visible.has(p));
    const canvas = canvasAround(shown, caseParts(keys, hands ?? d.hands, d.display, half));
    const { unit } = fitUnit(canvas, PHONE_STAGE, MIN_UNIT.phoneEdit);
    return touchGroups(keys, canvas, unit, d.display, visible).map((group) => ({ half, unit, group, keys }));
  });
}

describe("on a 390 px phone only keys under 24 px that touch share a target (D-687)", () => {
  for (const { definition: d } of listBoards()) {
    test(d.id, () => {
      const groups = phoneGroups(d.id);
      if (d.id !== "apple/macbook-ansi") {
        expect(groups).toEqual([]);
        return;
      }
      expect(groups).toHaveLength(1);
      const [{ half, group, keys }] = groups as [(typeof groups)[number]];
      expect(half).toBe("right");
      expect(group.keys).toHaveLength(2);
      const [up, down] = group.keys.map((p) => keys[p]) as [NonNullable<(typeof keys)[number]>, NonNullable<(typeof keys)[number]>];
      expect(up.h).toBe(0.5);
      expect(down.y).toBeCloseTo(up.y + 0.5);
      expect(group.box.width).toBeGreaterThanOrEqual(PHONE_TARGET_PX);
      expect(group.box.height).toBeGreaterThanOrEqual(PHONE_TARGET_PX);
    });
  }
});

describe("touchGroups", () => {
  const canvas = { minX: 0, minY: 0, width: 4, height: 2 };
  const key = (x: number, y: number, w = 1, h = 1) => ({ x, y, w, h, r: 0, rx: 0, ry: 0 });

  test("big keys never group", () => {
    expect(touchGroups([key(0, 0), key(1, 0)], canvas, 40, undefined, null)).toEqual([]);
  });

  test("a small key alone keeps its own target", () => {
    expect(touchGroups([key(0, 0, 1, 0.5), key(2, 0, 1, 0.5)], canvas, 30, undefined, null)).toEqual([]);
  });

  test("two stacked half-height keys share their union, top first", () => {
    const [group] = touchGroups([key(0, 0.5, 1, 0.5), key(0, 0, 1, 0.5)], canvas, 30, undefined, null);
    expect(group?.keys).toEqual([1, 0]);
    expect(group?.box.left).toBeCloseTo(0.045 * 30);
    expect(group?.box.top).toBeCloseTo(0.045 * 30);
    expect(group?.box.width).toBeCloseTo(0.91 * 30);
    expect(group?.box.height).toBeCloseTo(0.91 * 30);
  });

  test("a union under 24 px grows about its centre", () => {
    const [group] = touchGroups([key(0, 0, 0.5, 0.25), key(0, 0.25, 0.5, 0.25)], canvas, 30, undefined, null);
    expect(group?.box.width).toBe(PHONE_TARGET_PX);
    expect(group?.box.height).toBe(PHONE_TARGET_PX);
    expect((group?.box.left ?? 0) + PHONE_TARGET_PX / 2).toBeCloseTo(0.25 * 30);
  });

  test("a key on the hidden half doesn't join", () => {
    expect(touchGroups([key(0, 0, 1, 0.5), key(0, 0.5, 1, 0.5)], canvas, 30, undefined, new Set([0]))).toEqual([]);
  });
});
