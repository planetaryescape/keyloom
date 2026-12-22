import { describe, expect, test } from "bun:test";
import { applyWords, beforeTitle, cardTitle, keyPressTitle, modifierName, modWords } from "../../src/web/card/card-words.ts";
import { describeKey } from "../../src/layout/describe.ts";
import { tiny } from "../helpers/tiny.ts";
import { seatCard } from "../../src/web/card/card-seat.ts";
import { cardUnit } from "../../src/web/keyboard/useFitUnit.ts";
import type { Binding } from "../../src/layout/schema.ts";

const layout = {
  layers: [{ id: "base", name: "Base", bindings: [] }, { id: "nav", name: "navigate", bindings: [] }],
  macros: [{ id: "m", name: "ST_MACRO_0", steps: [] }],
  tapDances: [{ id: "d", name: "x", tap: { kind: "key" as const, code: "SPACE", mods: ["LALT" as const] }, doubleTap: { kind: "key" as const, code: "LEFT_BRACKET" } }],
  passthrough: [],
};
const ht = (hold: Binding extends never ? never : { mods: ("LCTL" | "RALT")[] } | { layerId: string }): Binding => ({ kind: "holdTap", tap: { code: "I" }, hold, profileId: "p" });

describe("the key card's words", () => {
  test("a changed tap names its existing hold once, while a changed hold shows both actions", () => {
    const original: Binding = { kind: "holdTap", tap: { code: "ESCAPE" }, hold: { mods: ["LCTL"] }, profileId: "p" };
    const tap: Binding = { ...original, tap: { code: "R" } };
    const both: Binding = { ...tap, hold: { mods: ["LALT"] } };
    expect(beforeTitle(original, tap, layout)).toBe("Esc");
    expect(keyPressTitle(tap, layout)).toBe("R, or hold for Control");
    expect(applyWords(original, tap, layout)).toBe("Change tap to R");
    expect(beforeTitle(original, both, layout)).toBe("Esc, or hold for Control");
    expect(applyWords(original, both, layout)).toBe("Tap for R, hold for Option");
    expect(beforeTitle(original, { ...tap, profileId: "tuned" }, layout)).toBe("Esc, or hold for Control");
  });

  test("a single modifier names the hand in the draft and on the save button", () => {
    const left: Binding = { kind: "modifier", mods: ["LCTL"] };
    const right: Binding = { kind: "modifier", mods: ["RCTL"] };
    expect(keyPressTitle(left, layout)).toBe("Left Control");
    expect(keyPressTitle(right, layout)).toBe("Right Control");
    expect(cardTitle({ kind: "key", code: "RIGHT_GUI" }, layout)).toBe("Right Command");
    expect(applyWords(left, right, layout)).toBe("Make it Right Control");
  });

  test("single modifiers keep their side and name on either slot of a hold-tap", () => {
    const board = tiny();
    const binding: Binding = { kind: "holdTap", tap: { code: "D" }, hold: { mods: ["LGUI"] }, profileId: "p" };
    board.layers[0]!.bindings[0] = binding;
    expect(describeKey(board, 0, 0, modifierName)?.headline).toBe("Tap for D, hold for Left Command");
    expect(describeKey(board, 0, 0)?.headline).toBe("Tap for D, hold for Left GUI");
    board.layers[0]!.bindings[0] = { ...binding, tap: { code: "RIGHT_ALT" }, hold: { layerId: board.layers[1]!.id } };
    expect(describeKey(board, 0, 0, modifierName)?.headline).toStartWith("Tap for Right Option, hold for ");
    board.layers[0]!.bindings[0] = { ...binding, tap: { code: "S", mods: ["LGUI"] }, hold: { mods: ["RCTL", "RALT"] } };
    expect(describeKey(board, 0, 0, modifierName)).toEqual(describeKey(board, 0, 0));
  });

  test("spoken labels follow the card, including through a transparent key, without rewriting shortcuts", () => {
    const board = tiny();
    board.layers[0]!.bindings[0] = { kind: "modifier", mods: ["RALT"] };
    board.layers[0]!.bindings[1] = { kind: "key", code: "S", mods: ["LCTL"] };
    board.layers[0]!.bindings[2] = { kind: "key", code: "LEFT_GUI" };
    expect(describeKey(board, 0, 0, modifierName)?.headline).toBe("Holds Right Option while pressed");
    expect(describeKey(board, 0, 1, modifierName)).toEqual(describeKey(board, 0, 1));
    expect(describeKey(board, 1, 2, modifierName)?.headline).toEndWith("Sends Left Command");
    expect(describeKey(board, 1, 2)?.headline).toEndWith("Sends Left GUI");
  });

  test("the same dance ID can change its hold, double tap and tap then hold", () => {
    const binding = { kind: "tapDance", tapDanceId: "d" } as const;
    const dance = { id: "d", name: "x", tap: { kind: "key", code: "A" }, doubleTap: { kind: "key", code: "B" } } as const;
    const before = keyPressTitle(binding, { ...layout, tapDances: [dance] });
    const after = keyPressTitle(binding, { ...layout, tapDances: [{
      ...dance, hold: { kind: "key", code: "H" }, doubleTap: { kind: "key", code: "C" }, tapThenHold: { kind: "key", code: "T" },
    }] });
    expect(before).toBe("A, twice for B");
    expect(after).toBe("A, twice for C, hold for H, tap then hold for T");
  });

  test("titles say what the key is", () => {
    expect(cardTitle({ kind: "key", code: "I" }, layout)).toBe("I");
    expect(cardTitle(ht({ mods: ["RALT"] }), layout)).toBe("I, or hold for Option");
    expect(cardTitle({ kind: "layer", action: "to", layerId: "nav" }, layout)).toBe("Go to Navigate");
    expect(cardTitle({ kind: "layer", action: "oneShot", layerId: "nav" }, layout)).toBe("Navigate for one key");
    expect(cardTitle({ kind: "macro", macroId: "m" }, layout)).toBe("A macro");
    expect(cardTitle({ kind: "tapDance", tapDanceId: "d" }, layout)).toBe("Option + Space, twice for [");
    expect(cardTitle({ kind: "native", firmware: "qmk", source: "OSM(MOD_LSFT)", label: "OS⇧" }, layout)).toBe("Shift for one key");
    expect(cardTitle({ kind: "native", firmware: "qmk", source: "RGB_HUD", label: "Hue-" }, layout)).toBe("Hue− (lights)");
  });

  test("Apply says the change in words", () => {
    expect(applyWords({ kind: "key", code: "I" }, ht({ mods: ["LCTL"] }), layout)).toBe("Hold I for Control");
    expect(applyWords({ kind: "key", code: "I" }, { kind: "key", code: "F17" }, layout)).toBe("Make it F17");
    expect(applyWords({ kind: "key", code: "I" }, { kind: "transparent" }, layout)).toBe("Let it fall through");
    expect(modWords(["LCTL", "LSFT", "LALT", "LGUI"])).toBe("Hyper");
    expect(modWords(["LSFT", "LGUI"])).toBe("Shift + Command");
  });
});

describe("where the card sits (BK: the halves part only when needed)", () => {
  const area = { x: 0, y: 100, w: 1366, h: 500 };
  const card = { w: 352, h: 380 };
  const row = (x0: number, n: number) => Array.from({ length: n }, (_, i) => ({ x: x0 + i * 50, y: 200, w: 46, h: 46 }));
  const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  test("a card that fits beside the board doesn't move it", () => {
    const left = row(500, 3);
    const right = row(700, 3);
    const seat = seatCard({ area, key: left[0]!, keyHand: "left", left, right, card });
    expect(seat.part).toBeNull();
    expect(seat.shift).toBe(0);
    expect([...left, ...right].some((b) => overlaps(b, { x: seat.x, y: seat.y, w: card.w, h: card.h }))).toBe(false);
  });

  const narrowArea = { x: 0, y: 100, w: 1000, h: 500 };

  test("a wide board parts: the half without the key slides by what the card needs, and the card sits in the gap", () => {
    const left = row(60, 7);
    const right = row(460, 7);
    const key = left[6]!;
    const seat = seatCard({ area: narrowArea, key, keyHand: "left", left, right, card, fitUnit: 50 });
    expect(seat.part?.hand).toBe("right");
    const centre = (left[0]!.x + right[6]!.x + right[6]!.w) / 2;
    const moved = (b: (typeof right)[number], dx: number) => ({ ...b, x: centre + (b.x - centre) * seat.scale + dx, w: b.w * seat.scale });
    const placed = { x: seat.x, y: seat.y, w: card.w, h: card.h };
    expect(left.some((b) => overlaps(moved(b, seat.shift), placed))).toBe(false);
    expect(right.some((b) => overlaps(moved(b, seat.shift + (seat.part?.px ?? 0)), placed))).toBe(false);
    expect(50 * seat.scale).toBe(44);
    expect(moved(right[0]!, seat.shift + seat.part!.px).x - placed.x - placed.w).toBeCloseTo(20);
  });

  test("the card uses the actual key size across resizes, including the minimum and whole pixel steps", () => {
    const left = row(60, 7);
    const right = row(460, 7);
    for (const fitUnit of [34, 43, 44, 45, 50, 55, 58]) {
      for (const w of [901, 980, 1024, 1120, 1280, 1440]) {
        const seat = seatCard({ area: { ...narrowArea, w }, key: left[0]!, keyHand: "left", left, right, card, fitUnit });
        const drawn = cardUnit(fitUnit, seat.scale);
        expect(drawn).toBeGreaterThanOrEqual(Math.min(44, fitUnit));
        expect(fitUnit * seat.scale).toBeCloseTo(drawn);
      }
    }
  });

  test("the selected edge of a one-piece keyboard stays in view even when the opposite end cannot fit", () => {
    const left = row(30, 17);
    const centre = (left[0]!.x + left[16]!.x + left[16]!.w) / 2;
    for (const key of left) {
      const seat = seatCard({ area: { ...narrowArea, w: 901 }, key, keyHand: null, left, right: [], card, fitUnit: 50 });
      const placed = { x: seat.x, y: seat.y, w: card.w, h: card.h };
      const shown = { ...key, x: centre + (key.x - centre) * seat.scale + seat.shift, w: key.w * seat.scale };
      expect(shown.x).toBeGreaterThan(0);
      expect(shown.x + shown.w).toBeLessThan(901);
      expect(overlaps(placed, shown)).toBe(false);
    }
  });

  test("a key on the right half parts the left half the other way", () => {
    const seat = seatCard({ area: narrowArea, key: row(460, 7)[0]!, keyHand: "right", left: row(60, 7), right: row(460, 7), card });
    expect(seat.part?.hand).toBe("left");
    expect(seat.part?.px).toBeLessThan(0);
  });
});

describe("a macro named only by its firmware slot", () => {
  test("is called by what it sends", async () => {
    const { macroWords } = await import("../../src/web/card/card-words.ts");
    expect(macroWords({ name: "ST_MACRO_1", steps: [{ op: "tap", code: "LEFT_GUI" }, { op: "waitMs", ms: 100 }, { op: "tap", code: "C" }] })).toBe("Command, then C");
    expect(macroWords({ name: "Copy, switch, paste", steps: [] })).toBe("Copy, switch, paste");
  });
});
