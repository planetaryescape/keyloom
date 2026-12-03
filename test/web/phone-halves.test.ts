import { describe, expect, test } from "bun:test";
import { isOnePiece } from "../../src/boards/one-piece.ts";
import { listBoards } from "../../src/boards/registry.ts";
import { GAP, canvasAround } from "../../src/web/keyboard/canvas.ts";
import { caseParts } from "../../src/web/keyboard/case-shape.ts";
import { applyDisplayRotation } from "../../src/web/keyboard/geometry.ts";
import { PHONE_TARGET_PX, centreHalves, phoneHalves, smallestKeyPx } from "../../src/web/keyboard/phone-halves.ts";
import { MIN_UNIT, fitUnit } from "../../src/web/keyboard/useFitUnit.ts";

const PHONE_STAGE = { width: 366, height: 592 };

describe("on a 390 px phone each shipped board shows whole only when every key keeps 24 px (D-681)", () => {
  for (const { definition: d, geometry } of listBoards()) {
    const keys = applyDisplayRotation(geometry.keys, d.display);
    const hands = phoneHalves(d, keys, PHONE_STAGE);

    test(`${d.id}`, () => {
      if (!isOnePiece(d, keys)) {
        expect(hands).toBe(d.hands);
        return;
      }
      const whole = fitUnit(canvasAround(keys, caseParts(keys, d.hands, d.display, null)), PHONE_STAGE, 0).unit;
      if (hands === null) {
        expect(smallestKeyPx(keys, whole)).toBeGreaterThanOrEqual(PHONE_TARGET_PX);
        return;
      }
      expect(smallestKeyPx(keys, whole)).toBeLessThan(PHONE_TARGET_PX);
      expect([...hands.left, ...hands.right].sort((a, b) => a - b)).toEqual(keys.map((_, p) => p));
      for (const half of ["left", "right"] as const) {
        const shown = keys.filter((_, p) => hands[half].includes(p));
        const { unit, overflowing } = fitUnit(canvasAround(shown, caseParts(keys, hands, d.display, half)), PHONE_STAGE, MIN_UNIT.phoneEdit);
        expect(overflowing).toBe(false);
        expect((1 - GAP) * unit).toBeGreaterThanOrEqual(PHONE_TARGET_PX);
      }
    });
  }

  test("the MacBook shows in halves", () => {
    const macbook = listBoards().find((b) => b.definition.id === "apple/macbook-ansi");
    if (macbook === undefined) throw new Error("no MacBook board");
    const keys = applyDisplayRotation(macbook.geometry.keys, macbook.definition.display);
    expect(phoneHalves(macbook.definition, keys, PHONE_STAGE)).not.toBeNull();
  });
});

describe("centreHalves", () => {
  const key = (x: number, w = 1) => ({ x, y: 0, w, h: 1, r: 0, rx: 0, ry: 0 });

  test("cuts at the middle of the keys' extent by each key's centre", () => {
    expect(centreHalves([key(0), key(1), key(2), key(3)])).toEqual({ left: [0, 1], right: [2, 3] });
  });

  test("a wide key that crosses the middle goes with the side its centre is on", () => {
    expect(centreHalves([key(0), key(1, 2.5), key(3.5), key(4.5)])).toEqual({ left: [0, 1], right: [2, 3] });
  });
});

test("a one-column board splits by position, so neither phone half is empty and its keys reach 24 px (D-681)", () => {
  const keys = Array.from({ length: 30 }, (_, y) => ({ x: 0, y, w: 1, h: 1, r: 0, rx: 0, ry: 0 }));
  const board = { hands: { left: keys.slice(0, 15).map((_, p) => p), right: keys.slice(15).map((_, p) => p + 15) }, display: { case: [] } };
  const hands = phoneHalves(board, keys, PHONE_STAGE);
  if (hands === null) throw new Error("the column drew whole");
  expect(hands.left).toEqual(board.hands.left);
  expect(hands.right).toEqual(board.hands.right);
  for (const half of ["left", "right"] as const) {
    const shown = keys.filter((_, p) => hands[half].includes(p));
    const { unit, overflowing } = fitUnit(canvasAround(shown, caseParts(keys, hands, board.display, half)), PHONE_STAGE, MIN_UNIT.phoneEdit);
    expect(overflowing).toBe(false);
    expect(smallestKeyPx(shown, unit)).toBeGreaterThanOrEqual(PHONE_TARGET_PX);
  }
});

test("an unmeasured stage keeps a one-piece board whole", () => {
  const keys = [0, 1, 2].map((x) => ({ x, y: 0, w: 1, h: 1, r: 0, rx: 0, ry: 0 }));
  expect(phoneHalves({ hands: { left: [0], right: [1, 2] }, display: { case: [] } }, keys, { width: 0, height: 0 })).toBeNull();
});
