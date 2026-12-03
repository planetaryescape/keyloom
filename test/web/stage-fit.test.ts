import { describe, expect, test } from "bun:test";
import { isOnePiece } from "../../src/boards/one-piece.ts";
import { listBoards } from "../../src/boards/registry.ts";
import { canvasAround } from "../../src/web/keyboard/canvas.ts";
import { caseParts } from "../../src/web/keyboard/case-shape.ts";
import { applyDisplayRotation } from "../../src/web/keyboard/geometry.ts";
import { phoneHalves } from "../../src/web/keyboard/phone-halves.ts";
import { MIN_UNIT, fitUnit } from "../../src/web/keyboard/useFitUnit.ts";

// Every shipped board, sized the way the editor sizes it, in the room the editor's stage gives it. The stage sizes are the
// .keyboard-well's content box measured in the demo editor (test/helpers/demo-sync.ts) at each window size, with no panel open; a
// change to the shell's layout that moves them should update this table.
//
// The phone row uses the editor's phone floor (D-675) and its choice of view (D-681): a split board's half, thumb cluster included, and a
// one-piece board whole or in halves fit the width under either pointer, with keys under 44 px only as far as that needs.
const STAGES = [
  { window: "1440x900", width: 1376, height: 545, min: MIN_UNIT.mouse, phone: false },
  { window: "1280x577", width: 1216, height: 356, min: MIN_UNIT.mouse, phone: false },
  { window: "390x844", width: 366, height: 592, min: MIN_UNIT.phoneEdit, phone: true },
] as const;

test("an empty case hint falls back to geometry for one-piece detection", () => {
  const keys = [0, 1].map((x) => ({ x, y: 0, w: 1, h: 1, r: 0, rx: 0, ry: 0 }));
  expect(isOnePiece({ hands: { left: [0], right: [1] }, display: { case: [] } }, keys)).toBe(true);
  expect(isOnePiece({ hands: { left: [0], right: [1] }, display: { case: [] } }, [keys[0]!, { ...keys[1]!, x: 4 }])).toBe(false);
});

describe("every shipped board fits the editor's stage", () => {
  for (const { definition: d, geometry } of listBoards()) {
    const keys = applyDisplayRotation(geometry.keys, d.display);
    const onePiece = isOnePiece(d, keys);

    test(`${d.id}: boards check and the editor agree on whether it is one piece`, () => {
      expect(isOnePiece(d, geometry.keys)).toBe(onePiece);
    });

    for (const stage of STAGES) {
      const hands = stage.phone ? phoneHalves(d, keys, stage) : null;
      const views = hands === null ? ([null] as const) : (["left", "right"] as const);
      for (const half of views) {
        test(`${d.id} at ${stage.window}${half === null ? "" : `, ${half} hand`}`, () => {
          const shown = half === null || hands === null ? keys : keys.filter((_, p) => hands[half].includes(p));
          const canvas = canvasAround(shown, caseParts(keys, hands ?? d.hands, d.display, half));
          const { unit, overflowing } = fitUnit(canvas, stage, stage.min);
          expect(canvas.height * unit).toBeLessThanOrEqual(stage.height + 1);
          expect(overflowing).toBe(false);
          // Keys are no smaller than the stage makes them: a board that fits at a fingertip's 44 px (or the 58 px maximum) is drawn there.
          if (stage.phone) expect(unit).toBe(Math.min(58, Math.floor(Math.min(stage.width / canvas.width, stage.height / canvas.height))));
        });
      }
    }
  }
});

// The stage drops its scroll box, and so stops clipping the board's shadow, only when this is false (docs/issues/stage-clips-board-shadow.md).
describe("a board overflows the stage on either side", () => {
  test("a board too tall for the stage at the smallest key overflows, though it fits sideways", () => {
    expect(fitUnit({ width: 10, height: 10 }, { width: 1000, height: 200 }, 34)).toEqual({ unit: 34, overflowing: true });
  });

  test("a board too wide for the stage at the smallest key overflows", () => {
    expect(fitUnit({ width: 40, height: 4 }, { width: 1000, height: 600 }, 34)).toEqual({ unit: 34, overflowing: true });
  });

  test("a board that fits both ways doesn't", () => {
    expect(fitUnit({ width: 20, height: 8 }, { width: 1000, height: 600 }, 34)).toEqual({ unit: 50, overflowing: false });
  });
});
