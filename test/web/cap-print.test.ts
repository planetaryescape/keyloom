import { describe, expect, test } from "bun:test";
import { listBoards } from "../../src/boards/registry.ts";
import { defaultShortLabel } from "../../src/layout/legend.ts";
import { canvasAround } from "../../src/web/keyboard/canvas.ts";
import { caseParts } from "../../src/web/keyboard/case-shape.ts";
import { CAP_INSET, CONDENSED_EM, HOLD_SIZE, LEGEND_FLOOR_PX, fitLegend, isCondensed, planPrint, textEm } from "../../src/web/keyboard/fit.ts";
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

  test("a tap with no short form prints alone when it can't sit above the front", () => {
    const px = { unit: 30, floor: 10 };
    const plan = planPrint({ tap: "Space" }, 10 / 30, { w: 1, h: 0.6 }, px);
    expect(plan.front).toBe(false);
    expect(plan.tap).toBe("Space");
  });

  test("an ordinary cap keeps its hold at a laptop's sizes", () => {
    for (let unit = 34; unit <= 58; unit += 1) {
      const px = { unit, floor: unit < 44 ? 10 : LEGEND_FLOOR_PX };
      const plan = planPrint({ tap: "A" }, fitLegend("⌥ option", 1, HOLD_SIZE, px, true).size, { w: 1, h: 0.91 }, px);
      expect(plan).toMatchObject({ tap: "A", front: true });
    }
  });
});
