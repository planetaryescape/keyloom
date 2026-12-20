import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { listBoards } from "../../src/boards/registry.ts";
import { defaultShortLabel } from "../../src/layout/legend.ts";
import { canvasAround } from "../../src/web/keyboard/canvas.ts";
import { caseParts } from "../../src/web/keyboard/case-shape.ts";
import { CAP_INSET, CONDENSED_EM, HOLD_SIZE, LEGEND_FLOOR_PX, PRINT_FACE, fitLegend, isCondensed, planPrint, printBoxes, textEm } from "../../src/web/keyboard/fit.ts";
import { applyDisplayRotation } from "../../src/web/keyboard/geometry.ts";
import { printBoxOf } from "../../src/web/keyboard/Keyboard.tsx";
import { MIN_UNIT } from "../../src/web/keyboard/useFitUnit.ts";

// R1-01: with a sheet open the stage narrows, and a stacked tap and hold must still never print over each other on any cap of any
// shipped board. Caps are checked at every unit the editor can draw: from the phone's smallest fitted key to the 58 px maximum, with the
// floor the editor uses at that size (Keyboard.tsx: 10 px under 44 px keys, else 11).
const STACKS: readonly { tap: string; hold: string; layer?: true }[] = [
  { tap: "Layer 3", hold: "hold", layer: true },
  { tap: "Navigate", hold: "go to", layer: true },
  { tap: "Symbols", hold: "toggle", layer: true },
  { tap: "Layer 12", hold: "once", layer: true },
  { tap: "A", hold: "⌥ option" },
  { tap: "Space", hold: "⌘ command" },
  { tap: "⌫", hold: "Layer 1" },
  { tap: "F12", hold: "Layer 3" },
];

function overprints(): string[] {
  const failures: string[] = [];
  for (const { definition: d, geometry } of listBoards()) {
    const keys = applyDisplayRotation(geometry.keys, d.display);
    const canvas = canvasAround(keys, caseParts(keys, d.hands, d.display, null));
    const surface = d.display?.surface === "deck" ? "deck" : "sculpted";
    keys.forEach((key, index) => {
      if (d.display?.keyShapes?.[String(index)]?.profile === "flat") return;
      const box = printBoxOf(key, canvas);
      for (let unit = MIN_UNIT.phoneEdit; unit <= 58; unit += 1) {
        const px = { unit, floor: unit < 44 ? 10 : LEGEND_FLOOR_PX };
        for (const stack of STACKS) {
          const frontSize = fitLegend(stack.hold, box.w, HOLD_SIZE, px, true).size;
          const plan = planPrint({ tap: stack.tap, short: stack.layer ? defaultShortLabel(stack.tap) : undefined }, frontSize, box, px, surface);
          if (!plan.front) continue;
          const where = `${d.id} key ${index + 1} at ${unit} px: "${plan.tap}" over "${stack.hold}"`;
          const width = textEm(plan.tap) * (isCondensed(plan.tap) ? CONDENSED_EM : 1) * plan.fit.size;
          if (width > box.w - CAP_INSET + 1e-9) failures.push(`${where} is wider than the cap`);
          if (plan.fit.size * unit < px.floor - 1e-9) failures.push(`${where} is under the floor`);
          if (plan.frontBox === null || plan.tapBox.bottom > plan.frontBox.top + 1e-9) failures.push(`${where} overlaps the front`);
        }
      }
    });
  }
  return failures;
}

// PR #365 review: the front's band was 0.185 u tall, so at a 30 px key a 10 px front was clipped. The band now grows to the front's line,
// in keyboard.css and in the plan, whose front then sits wholly on the cap above its bottom inset.
test("a front at the legend floor fits its band at a phone's key size and keeps its place at full size", () => {
  const css = readFileSync(new URL("../../src/web/keyboard/keyboard.css", import.meta.url), "utf8");
  expect(css).toMatch(/^\.cap-front \{[^}]*height: max\(1em, calc\(var\(--u\) \* 0\.185\)\);/m);
  const small = printBoxes(0.4, 10 / 30, 0.91);
  expect(small.frontBox?.bottom).toBeCloseTo(0.91 - PRINT_FACE.sculpted.frontBottom, 9);
  expect(small.frontBox?.top).toBeCloseTo(0.91 - PRINT_FACE.sculpted.frontBottom - 10 / 30, 9);
  const full = printBoxes(0.4, HOLD_SIZE.max, 0.91);
  expect(((full.frontBox?.top ?? 0) + (full.frontBox?.bottom ?? 0)) / 2).toBeCloseTo(0.91 - PRINT_FACE.sculpted.frontBottom - PRINT_FACE.sculpted.frontHeight / 2, 9);
});

describe("a cap's tap and front never overprint", () => {
  test("on every key of every shipped board, at every drawn size", () => {
    expect(overprints()).toEqual([]);
  });

  test("the Moonlander's turned thumb takes a layer's short form, not two lines, beside an open sheet", () => {
    const board = listBoards().find((b) => b.definition.id === "zsa/moonlander");
    if (board === undefined) throw new Error("no Moonlander");
    const keys = applyDisplayRotation(board.geometry.keys, board.definition.display);
    const canvas = canvasAround(keys, caseParts(keys, board.definition.hands, board.definition.display, null));
    const box = printBoxOf(keys[66] as (typeof keys)[number], canvas);
    const px = { unit: 45, floor: LEGEND_FLOOR_PX };
    const plan = planPrint({ tap: "Layer 3", short: "L3" }, fitLegend("hold", box.w, HOLD_SIZE, px, true).size, box, px);
    expect(plan).toMatchObject({ tap: "L3", front: true, fit: { fits: true } });
  });

  test("a compact mark replaces a clipped word with or without a hold", () => {
    const box = { w: 1, h: 0.91 };
    const small = { unit: 20, floor: 10 };
    const large = { unit: 55, floor: 11 };
    const space = { tap: "Space", short: "␣" };
    for (const front of [null, 0.5]) {
      const plan = planPrint(space, front, box, small);
      expect(plan).toMatchObject({ tap: "␣", fit: { fits: true } });
      expect(plan.fit.size * small.unit).toBeGreaterThanOrEqual(10);
    }
    expect(planPrint(space, HOLD_SIZE.max, box, large)).toMatchObject({ tap: "Space", front: true });
    expect(planPrint({ tap: "Home", short: "↖" }, null, box, small).tap).toBe("↖");
  });

  test("a tap with no short form prints alone when it can't sit above the front", () => {
    const px = { unit: 30, floor: 10 };
    const plan = planPrint({ tap: "Space" }, 10 / 30, { w: 1, h: 0.6 }, px);
    expect(plan.front).toBe(false);
    expect(plan.tap).toBe("Space");
  });

  test("a MacBook letter and its hold both fit on the phone and the saved key", () => {
    for (const [unit, floor, h] of [[33, 10, 0.95], [36, 11, 0.91], [30, 10, 0.91]] as const) {
      const front = fitLegend("⌘", 1, HOLD_SIZE, { unit, floor }, true);
      const plan = planPrint({ tap: "W" }, front.size, { w: 1, h }, { unit, floor }, "deck");
      expect(plan.front).toBe(true);
      expect(plan.tapBox.top - PRINT_FACE.deck.top).toBeGreaterThanOrEqual(0);
      expect((plan.frontBox!.top - plan.tapBox.bottom) * unit).toBeGreaterThanOrEqual(0.99);
      expect(plan.fit.size * unit).toBeGreaterThanOrEqual(floor - 1e-9);
      expect(plan.frontBox!.bottom).toBeLessThanOrEqual(h);
    }
  });

  test("an undersized deck still shows only the tap and a full-size one stays centred", () => {
    const box = { w: 1, h: 0.95 };
    const tiny = planPrint({ tap: "W" }, 10 / 20, box, { unit: 20, floor: 10 }, "deck");
    expect(tiny.front).toBe(false);
    const large = planPrint({ tap: "W" }, 11 / 58, box, { unit: 58, floor: 11 }, "deck");
    expect(large.front).toBe(true);
    expect(large.tapBox).toEqual(printBoxes(large.fit.size, null, box.h, "deck").tapBox);
  });

  test("an ordinary cap keeps its hold at a laptop's sizes", () => {
    for (let unit = 34; unit <= 58; unit += 1) {
      const px = { unit, floor: unit < 44 ? 10 : LEGEND_FLOOR_PX };
      const plan = planPrint({ tap: "A" }, fitLegend("⌥ option", 1, HOLD_SIZE, px, true).size, { w: 1, h: 0.91 }, px);
      expect(plan).toMatchObject({ tap: "A", front: true });
    }
  });
});
