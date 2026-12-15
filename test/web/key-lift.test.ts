import { expect, test } from "bun:test";
import { liftPath } from "../../src/web/card/useKeyLift.ts";

const source = { left: 78, top: 319, width: 34, height: 34 };
const slot = { left: 77, top: 564, width: 112, height: 112 };

test("a phone key leaves the tapped spot when the board moves up to make room for the sheet", () => {
  const start = liftPath(source, slot, 112, 112, 0);
  expect(start.left + 56).toBe(95);
  expect(start.top + 56).toBe(336);
  expect(start.scale * 112).toBeCloseTo(34);
  expect(start.angle).toBeCloseTo(0);
});

test("the last frame lands on the moving card at its current scale", () => {
  for (const top of [412, 443, 568]) {
    const end = liftPath(source, { ...slot, width: 109, height: 109, top }, 112, 112, 1);
    expect(end.left).toBeCloseTo(slot.left - 1.5);
    expect(end.top).toBeCloseTo(top - 1.5);
    expect(end.scale * 112).toBeCloseTo(109);
    expect(end.angle).toBeCloseTo(0);
  }
});

test("a card crossing the center of the key never flips the lift to the other side", () => {
  const left = liftPath(source, { ...slot, left: 38.99 }, 112, 112, 0.5);
  const right = liftPath(source, { ...slot, left: 39.01 }, 112, 112, 0.5);
  expect(Math.abs(left.left - right.left)).toBeLessThan(0.05);
  expect(Math.abs(left.angle - right.angle)).toBeLessThan(0.01);
});

test("even a wide space bar lifts in proportion and settles without a jump", () => {
  let previous = 0;
  for (let i = 0; i <= 60; i++) {
    const { scale } = liftPath({ ...source, width: 362, height: 58 }, slot, 112, 112, i / 60);
    expect(scale).toBeGreaterThanOrEqual(0.99);
    expect(scale).toBeLessThan(1.17);
    if (i > 0) expect(Math.abs(scale - previous)).toBeLessThan(0.02);
    previous = scale;
  }
});
