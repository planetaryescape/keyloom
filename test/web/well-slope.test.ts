import { expect, test } from "bun:test";
import { wellSlopes } from "../../src/web/keyboard/well-slope.ts";

const key = (x: number, y: number, r = 0) => ({ x, y, r, h: 1, w: 1, rx: 0, ry: 0 });

test("the slope follows the first and last key of each column despite stagger and binding order", () => {
  const keys = [key(0, 2), key(1, 0.5), key(0, 1), key(1, 1.5), key(0, 0), key(1, 4.5)];
  expect(wellSlopes(keys)).toEqual([1, -1, 0, -0.5, -1, 1]);
});

test("a rotated thumb fan never tilts its column and isolated keys stay level", () => {
  expect(wellSlopes([key(0, 1), key(0, 2), key(0, 5, 45), key(1, 3), key(7, 3, -30)])).toEqual([-1, 1, 0, 0, 0]);
  expect(wellSlopes([])).toEqual([]);
});
