import { expect, test } from "bun:test";
import { capEdge, endOnEdge, maskFor } from "../../src/web/card/cap-edge.ts";
import { GAP } from "../../src/web/keyboard/canvas.ts";

const key = { x: 0, y: 0, w: 1 + GAP, h: 1 + GAP, r: 0, rx: 0, ry: 0 };
const center = { x: 100, y: 100 };

test("the thread meets a rotated thumb key where the edge crosses the line to the card", () => {
  const turned = capEdge(center, { ...key, r: 30 }, undefined, 0, 50, 0, 1);
  const edge = endOnEdge(turned, { x: 300, y: 100 });
  expect(edge.x).toBeCloseTo(100 + 25 / Math.cos(Math.PI / 6));
  expect(edge.y).toBe(100);
  expect(maskFor(turned)).not.toContain("NaN");
});

test("a round dial has the same radius on a diagonal and a horizontal line", () => {
  const dial = capEdge(center, key, { keyShapes: { 3: { kind: "rotary-encoder" } } }, 3, 64, 0, 1);
  for (const angle of [0, 0.4, Math.PI / 4, -2.7]) {
    const edge = endOnEdge(dial, { x: 100 + Math.cos(angle) * 200, y: 100 + Math.sin(angle) * 200 });
    expect(Math.abs(Math.hypot(edge.x - 100, edge.y - 100) - 32)).toBeLessThan(0.2);
  }
});

test("an angled outline is the edge, including after the key rises", () => {
  const thumb = capEdge(center, key, {
    keyShapes: { 2: { outline: [[0, 0.4], [0.5, 0], [1, 0.4], [1, 1], [0, 1]] } },
  }, 2, 80, -0.1, 1.1);
  const edge = endOnEdge(thumb, { x: 200, y: -8 });
  expect(edge.x).toBeCloseTo(100 + 44 / 1.8);
  expect(edge.y).toBeCloseTo(92 - 44 / 1.8);
  expect(maskFor(thumb)).toContain("100,48");
});

test("the lift follows the rotated key and reduced motion keeps it at rest", () => {
  const vertical = { ...key, r: 90 };
  const lifted = capEdge(center, vertical, undefined, 1, 40, -0.1, 1.1);
  const still = capEdge(center, vertical, undefined, 1, 40, 0, 1);
  expect(endOnEdge(lifted, { x: 180, y: 100 }).x).toBeCloseTo(126);
  expect(endOnEdge(still, { x: 180, y: 100 }).x).toBeCloseTo(120);
});
