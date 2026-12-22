import { describe, expect, test } from "bun:test";
import { applyDisplayRotation, rotatedCorners } from "../../src/web/keyboard/geometry.ts";
import { caseBounds, caseParts, convexHull, roundedPath } from "../../src/web/keyboard/case-shape.ts";
import { isOnePiece } from "../../src/boards/one-piece.ts";
import type { GeometryKey } from "../../src/boards/schema.ts";

const load = async (dir: string) => {
  const board = await Bun.file(new URL(`../../boards/${dir}/board.json`, import.meta.url)).json();
  const geometry = await Bun.file(new URL(`../../boards/${dir}/geometry.json`, import.meta.url)).json();
  return { board, keys: applyDisplayRotation(geometry.keys, board.display) };
};

describe("a board's case (D-266)", () => {
  test("a trackball part keeps its hand, so it parts and shows with its half (D-353)", () => {
    const keys = [{ x: 0, y: 0, w: 1, h: 1, r: 0, rx: 0, ry: 0 }, { x: 3, y: 0, w: 1, h: 1, r: 0, rx: 0, ry: 0 }];
    const ball = { hand: "right" as const, kind: "ball" as const, d: "M3,2 A0.5,0.5 0 1,0 4,2 A0.5,0.5 0 1,0 3,2 Z" };
    const display = { case: [{ hand: "left" as const, kind: "body" as const, d: "M-1,-1 L2,-1 L2,2 Z" }, ball] };
    expect(caseParts(keys, { left: [0], right: [1] }, display, "right")).toEqual([ball]);
    expect(caseParts(keys, { left: [0], right: [1] }, display, "left").map((part) => part.kind)).toEqual(["body"]);
  });

  test("each Keebart half has an inset plate, a homing key and an encoder", async () => {
    const { board, keys } = await load("keebart/corne-choc-pro-bt");
    expect(board.display.surface).toBe("choc");
    for (const hand of ["left", "right"] as const) {
      expect(caseParts(keys, board.hands, board.display, hand).map((p) => p.kind)).toEqual(["body", "inset"]);
      const homing = board.hands[hand].filter((i: number) => board.display.keyShapes[i]?.profile === "homing");
      expect(homing).toEqual([hand === "left" ? 18 : 23]);
      const encoders = board.hands[hand].filter((i: number) => board.display.keyShapes[i]?.kind === "rotary-encoder");
      expect(encoders).toEqual([hand === "left" ? 6 : 7]);
      const knob = keys[encoders[0]]!;
      expect(knob.w).toBe(knob.h);
      expect(knob.y + knob.h).toBeLessThanOrEqual(keys[hand === "left" ? 20 : 21]!.y);
    }
  });

  test("the Moonlander is drawn from the real object: a body and a hinged thumb module per half, with its tenting leg (D-277)", async () => {
    const { board, keys } = await load("zsa/moonlander");
    const parts = caseParts(keys, board.hands, board.display);
    expect(parts.filter((part) => part.kind === "body").map((part) => part.hand)).toEqual(["left", "right"]);
    expect(parts.filter((part) => part.kind === "module").map((part) => part.hand)).toEqual(["left", "right"]);
    for (const kind of ["leg", "hinge", "foot", "knob", "bolt"]) {
      expect(parts.filter((part) => part.kind === kind).map((part) => part.hand)).toEqual(["left", "right"]);
    }
    // Every key sits on its half's body or module, so the case is under the keys it belongs to.
    const bounds = caseBounds(parts.filter((part) => part.kind === "body" || part.kind === "module"));
    for (const key of keys) {
      expect(key.x).toBeGreaterThan(bounds?.minX ?? Infinity);
      expect(key.y).toBeGreaterThan(bounds?.minY ?? Infinity);
    }
  });

  test("the Glove80 is drawn from the real object: a sculpted body and a curved thumb module per half, with its column wells (D-341)", async () => {
    const { board, keys } = await load("moergo/glove80");
    const parts = caseParts(keys, board.hands, board.display);
    expect(parts.filter((part) => part.kind === "body").map((part) => part.hand)).toEqual(["left", "right"]);
    expect(parts.filter((part) => part.kind === "module").map((part) => part.hand)).toEqual(["left", "right"]);
    const thumbs = keys.filter((key) => key.r !== 0).length;
    expect(parts.filter((part) => part.kind === "well").length).toBeGreaterThan(thumbs);
    // The halves stand apart: the left half's case ends before the right half's begins, thumb modules included.
    const left = caseBounds(parts.filter((part) => part.hand === "left" && part.kind !== "well"));
    const right = caseBounds(parts.filter((part) => part.hand === "right" && part.kind !== "well"));
    expect((right?.minX ?? 0) - (left?.maxX ?? Infinity)).toBeGreaterThan(0.1);
    // A phone's one hand keeps only that hand's body, module and wells.
    expect(caseParts(keys, board.hands, board.display, "right").every((part) => part.hand === "right")).toBe(true);
  });

  test("the MacBook is one deck with its keyboard well, speaker grilles and Touch ID, though its hands interleave", async () => {
    const { board, keys } = await load("apple/macbook-ansi");
    const parts = caseParts(keys, board.hands, board.display);
    expect(parts.map((part) => part.kind)).toEqual(["deck", "recess", "grille", "grille", "sensor", "knurl"]);
    expect(parts.every((part) => part.hand === null)).toBe(true);
    // Cut to one hand, a one-piece case falls back to a deck around that hand's keys. A phone no longer asks for this: it shows a
    // one-piece board whole (D-351).
    expect(caseParts(keys, board.hands, board.display, "left").map((part) => part.kind)).toEqual(["deck", "recess"]);
    // The function row is drawn full height, as on a MacBook Pro, and the rows below it move down to make room.
    expect(keys[0]?.h).toBe(1);
    expect(keys[13]?.y).toBe(1);
  });

  test("the Corne is two PCBs, each with its OLED cover", async () => {
    const { board, keys } = await load("foostan/corne");
    expect(caseParts(keys, board.hands, board.display).map((part) => `${part.kind}:${part.hand}`)).toEqual(["body:left", "screen:left", "body:right", "screen:right"]);
  });

  test("a board with no display hints gets two plain bodies from its keys", async () => {
    const { board, keys } = await load("foostan/corne");
    expect(caseParts(keys, board.hands, undefined).map((part) => part.kind)).toEqual(["body", "body"]);
  });

  test("an empty custom case still generates an enclosure, including on a phone", async () => {
    const { board, keys } = await load("foostan/corne");
    expect(caseParts(keys, board.hands, { case: [] })).toEqual(caseParts(keys, board.hands, undefined));
    expect(caseParts(keys, board.hands, { case: [] }, "right").map((part) => part.hand)).toEqual(["right"]);
  });

  test("adjacent hands share one generated enclosure, rather than inventing a physical split", () => {
    const keys = [0, 1, 2, 3].map((x) => ({ x, y: 0, w: 1, h: 1, r: 0, rx: 0, ry: 0 }));
    const parts = caseParts(keys, { left: [0, 1], right: [2, 3] }, undefined);
    expect(parts.map((part) => ({ kind: part.kind, hand: part.hand }))).toEqual([{ kind: "body", hand: null }]);
    const bounds = caseBounds(parts)!;
    expect(bounds.minX).toBeLessThan(0);
    expect(bounds.maxX).toBeGreaterThan(4);
  });

  test("an unmodelled ortholinear board is one enclosure, not a body for each hand", () => {
    const keys: GeometryKey[] = Array.from({ length: 12 }, (_, i) => ({ x: i % 4, y: Math.floor(i / 4), w: 1, h: 1, r: 0, rx: 0, ry: 0 }));
    const hands = { left: [0, 1, 4, 5, 8, 9], right: [2, 3, 6, 7, 10, 11] };
    const before = structuredClone(keys);
    for (const display of [undefined, { case: [] }]) {
      expect(isOnePiece({ hands, display }, keys)).toBe(true);
      const parts = caseParts(keys, hands, display);
      expect(parts).toHaveLength(1);
      expect(parts[0]).toMatchObject({ kind: "body", hand: null });
      const bounds = caseBounds(parts);
      expect(bounds?.minX).toBeLessThan(0);
      expect(bounds?.maxX).toBeGreaterThan(4);
      expect(bounds?.minY).toBeLessThan(0);
      expect(bounds?.maxY).toBeGreaterThan(3);
    }
    expect(keys).toEqual(before);
  });

  test("an unmodelled split keeps its rotated thumbs inside separate cases and respects the phone's half", async () => {
    const { board, keys } = await load("foostan/corne");
    const before = structuredClone(keys);
    const parts = caseParts(keys, board.hands, undefined);
    expect(parts.map((part) => part.hand)).toEqual(["left", "right"]);
    for (const hand of ["left", "right"] as const) {
      const half = caseParts(keys, board.hands, undefined, hand);
      expect(half).toEqual(parts.filter((part) => part.hand === hand));
      const bounds = caseBounds(half)!;
      for (const p of board.hands[hand]) {
        for (const corner of rotatedCorners(keys[p]!)) {
          expect(corner.x).toBeGreaterThan(bounds.minX);
          expect(corner.x).toBeLessThan(bounds.maxX);
          expect(corner.y).toBeGreaterThan(bounds.minY);
          expect(corner.y).toBeLessThan(bounds.maxY);
        }
      }
    }
    expect(keys).toEqual(before);
  });

  test("the inferred case and phone agree at the half-unit split boundary", () => {
    const hands = { left: [0], right: [1] };
    for (const [gap, pieces] of [[0.49, 1], [0.5, 2], [1, 2]] as const) {
      const keys = [{ x: 0, y: 0, w: 1, h: 1, r: 0, rx: 0, ry: 0 }, { x: 1 + gap, y: 0, w: 1, h: 1, r: 0, rx: 0, ry: 0 }];
      expect(caseParts(keys, hands, undefined)).toHaveLength(pieces);
      expect(isOnePiece({ hands }, keys)).toBe(pieces === 1);
    }
  });

  test("missing geometry does not fabricate an empty enclosure", () => {
    expect(caseParts([], { left: [], right: [] }, undefined)).toEqual([]);
    expect(caseParts([], { left: [], right: [] }, { case: [] })).toEqual([]);
  });

  test("one hand on a phone draws only that hand's case", async () => {
    const { board, keys } = await load("zsa/moonlander");
    const parts = caseParts(keys, board.hands, board.display, "left");
    expect(parts.length).toBeGreaterThan(0);
    expect(parts.every((part) => part.hand === "left")).toBe(true);
  });
});

describe("outline helpers", () => {
  test("keys turned about their own middle keep a hull enclosure, not a fan drawn through the pivot", () => {
    const pad = 0.24;
    const keys = [0, 1, 2, 3].map((x) => ({ x, y: 0, w: 1, h: 1, r: 45, rx: 1.5, ry: 0.5 }));
    const [part] = caseParts(keys, { left: [0, 1, 2, 3], right: [] }, { caseHug: pad });
    const expected = roundedPath(convexHull(keys.flatMap((key) => rotatedCorners({ ...key, x: key.x - pad, y: key.y - pad, w: key.w + 2 * pad, h: key.h + 2 * pad }))), pad * 1.2);
    expect(part?.d).toBe(expected);
    expect((part?.d.match(/Q/g) ?? []).length).toBeLessThan(10);
    expect(part?.d).toEndWith("Z");
  });

  test("a tilted grid whose padded fan arc would wrap falls back to a convex hull", () => {
    const pad = 0.24;
    const keys: GeometryKey[] = Array.from({ length: 9 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3), w: 1, h: 1, r: 15, rx: -0.3, ry: 0 }));
    const [part] = caseParts(keys, { left: [0, 1, 2, 3, 4, 5, 6, 7, 8], right: [] }, { caseHug: pad });
    const expected = roundedPath(convexHull(keys.flatMap((key) => rotatedCorners({ ...key, x: key.x - pad, y: key.y - pad, w: key.w + 2 * pad, h: key.h + 2 * pad }))), pad * 1.2);
    expect(part?.d).toBe(expected);
    expect(part?.d.match(/Q/g)).toHaveLength(4);
  });

  test("wide rotated keys whose edge midpoint dips near the pivot fall back to a convex hull", () => {
    const pad = 0.24;
    const keys: GeometryKey[] = [
      { x: 0, y: 0, w: 2, h: 1, r: 15, rx: 1, ry: -0.5 },
      { x: 0, y: 1, w: 2, h: 1, r: 15, rx: 1, ry: -0.5 },
    ];
    const [part] = caseParts(keys, { left: [0, 1], right: [] }, { caseHug: pad });
    const expected = roundedPath(convexHull(keys.flatMap((key) => rotatedCorners({ ...key, x: key.x - pad, y: key.y - pad, w: key.w + 2 * pad, h: key.h + 2 * pad }))), pad * 1.2);
    expect(part?.d).toBe(expected);
  });

  test("a genuine thumb fan keeps its curved band", async () => {
    const { board, keys } = await load("moergo/glove80");
    const thumbs = board.hands.left.filter((i: number) => keys[i]?.r !== 0);
    const thumbKeys = thumbs.map((i: number) => keys[i]!);
    const [part] = caseParts(thumbKeys, { left: thumbKeys.map((_: GeometryKey, i: number) => i), right: [] }, { caseHug: 0.24 });
    expect((part?.d.match(/Q/g) ?? []).length).toBeGreaterThan(10);
  });

  test("the hull keeps the outside corners only", () => {
    const hull = convexHull([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 0, y: 2 }]);
    expect(hull).toHaveLength(4);
  });

  test("a rounded path is closed, and each side of a corner rounds by at most half its own edge", () => {
    const d = roundedPath([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 10 }, { x: 0, y: 10 }], 5);
    expect(d.endsWith("Z")).toBe(true);
    // Along the 10-long edge the radius of 5 fits; along the 1-long edge it stops at 0.5.
    expect(d.startsWith("M0,5 Q0,0 0.5,0")).toBe(true);
  });
});

describe("the Moonlander's thumb modules mirror each other (P1 review)", () => {
  test("the right module has the left one's size, turned the other way", async () => {
    const { board, keys } = await load("zsa/moonlander");
    const modules = caseParts(keys, board.hands, board.display).filter((part) => part.kind === "module");
    const size = (d: string) => {
      const xs = [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => Number(m[1]));
      const ys = [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => Number(m[2]));
      return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), top: Math.min(...ys) };
    };
    const [left, right] = modules.map((part) => size(part.d));
    expect(Math.abs((left?.w ?? 0) - (right?.w ?? 0))).toBeLessThan(0.01);
    expect(Math.abs((left?.h ?? 0) - (right?.h ?? 0))).toBeLessThan(0.01);
    expect(Math.abs((left?.top ?? 0) - (right?.top ?? 0))).toBeLessThan(0.01);
  });

  test("the red thumb caps keep their firmware positions, reshaped as houses that sit on their modules", async () => {
    const { board, keys } = await load("zsa/moonlander");
    expect(board.display.keycaps).toEqual({ "59": "red", "60": "red" });
    expect(Object.keys(board.display.keyShapes)).toEqual(["59", "60"]);
    // The thumb keys turn with their module, inward on each half.
    for (const p of [59, 66, 67, 68]) expect(keys[p]?.r).toBe(51);
    for (const p of [60, 69, 70, 71]) expect(keys[p]?.r).toBe(-51);
    expect(keys[59]?.h).toBe(1.2);
    expect(keys[59]?.w).toBe(2);
  });
});

describe("case bounds", () => {
  test("reads M, L, Q and the end point of A", () => {
    expect(caseBounds([{ kind: "hole", hand: null, d: "M0,1 L2,1 Q3,0 3,4 A1,1 0 1,0 -1,2 Z" }])).toEqual({ minX: -1, minY: 0, maxX: 3, maxY: 4 });
  });
});
