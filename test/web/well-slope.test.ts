import { expect, test } from "bun:test";
import { keyProfiles } from "../../src/web/keyboard/materials.ts";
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

test("a well reflects light at its own angle while a rotated thumb and a slab stay level", () => {
  const keys = [key(0, 0), key(0, 1), key(0, 2), key(0, 3, 45)];
  expect(keyProfiles(keys, { surface: "wells" })?.map((p) => p?.["--cap-angle"])).toEqual(["0%", "50%", "100%", "50%"]);
  expect(keyProfiles(keys, undefined)?.map((p) => p?.["--cap-angle"])).toEqual(keys.map(() => "50%"));
  expect(keyProfiles([], undefined)).toEqual([]);
});

test("moving the whole keyboard preserves the light on each switch", () => {
  const keys = [key(0, 0), key(1, 0), key(2, 1), key(3, 1)];
  const profiles = keyProfiles(keys, undefined);
  expect(profiles).toEqual(keyProfiles(keys.map((k) => key(k.x + 10, k.y - 5)), undefined));
  expect(Number(profiles?.[1]?.["--cap-light"])).toBeGreaterThan(Number(profiles?.[3]?.["--cap-light"]));
});

test("separate physical finishes and nonstandard contours never get a square dish", () => {
  const keys = [key(0, 0), key(1, 0), key(2, 0), key(3, 0), key(4, 0)];
  expect(keyProfiles(keys, { surface: "deck" })).toBeNull();
  expect(keyProfiles(keys, { surface: "choc" })).toBeNull();
  expect(keyProfiles(keys, { materials: { case: { light: "#dddddd", dark: "#333333" } } })).toBeNull();
  const profiles = keyProfiles(keys, {
    keycaps: { 0: "red" },
    keyShapes: {
      1: { outline: [[0, 0.5], [0.5, 0], [1, 0.5], [0.5, 1]] },
      2: { kind: "rotary-encoder" },
      3: { profile: "flat" },
      4: { profile: "homing" },
    },
  });
  expect(profiles?.map(Boolean)).toEqual([false, false, false, false, true]);
});
