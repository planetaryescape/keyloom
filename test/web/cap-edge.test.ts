import { expect, test } from "bun:test";
import { capEdge, cardThreads, endOnEdge, maskFor } from "../../src/web/card/cap-edge.ts";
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

const card = { x: 532, y: 73, width: 376 };
const cap = (x: number, y: number, r = 0) => capEdge({ x, y }, { ...key, r }, undefined, 0, 46, 0, 1);

test("the links to two keys stay in order up to the nearer key, in either direction", () => {
  const anchors = [cap(128, 340), cap(275, 313), cap(128, 426, 24), cap(185, 140), cap(250, 140), cap(290, 40)];
  for (const hand of [anchors, anchors.map(({ x, y }) => cap(1440 - x, y, -24))]) {
    for (const a of hand) {
      for (const b of hand) {
        if (a === b) continue;
        const { thread, second } = cardThreads({ ...card, key: a }, b);
        if (!second) throw new Error("The second key has no link");
        expect(cardThreads({ ...card, key: b }, a)).toEqual({ thread: second, second: thread });
        const [upper, lower] = thread.y1 < second.y1 ? [thread, second] : [second, thread];
        expect(lower.y1 - upper.y1).toBe(46);
        const distance = Math.min(Math.abs(upper.x2 - upper.x1), Math.abs(lower.x2 - lower.x1));
        const height = (line: typeof thread) => line.y1 + (line.y2 - line.y1) * distance / Math.abs(line.x2 - line.x1);
        expect(height(upper)).toBeLessThan(height(lower));
      }
    }
  }
});

test("keys on opposite sides keep their own nearest point on the card", () => {
  const left = cap(128, 340);
  const right = cap(1290, 145);
  const single = cardThreads({ ...card, key: left });
  expect(single.second).toBeUndefined();
  const { thread, second } = cardThreads({ ...card, key: left }, right);
  expect(thread).toEqual(single.thread);
  expect(thread.x1).toBe(card.x);
  expect(second).toMatchObject({ x1: card.x + card.width, y1: 145 });
});
