import { describe, expect, test } from "bun:test";
import { getBoard } from "../../src/boards/registry.ts";
import { align } from "../../src/lab/align.ts";
import { outcomeDifferences, physicalDifferences } from "../../src/lab/classify.ts";
import { intentSteps, positionsByCode } from "../../src/lab/intent.ts";
import { keptDefinitions } from "../../src/layout/kept-behaviours.ts";
import { nativeTapCode } from "../../src/layout/native-tap.ts";
import type { Binding, Layout } from "../../src/layout/schema.ts";
import { analyseErgonomics } from "../../src/validation/ergonomics.ts";

const k = (code: string): Binding => ({ kind: "key", code });
const none: Binding = { kind: "none" };

const LAYER_ON_HOLD = `layer_on_hold: layer_on_hold {
  compatible = "zmk,behavior-hold-tap";
  #binding-cells = <2>;
  bindings = <&sl>, <&kp>;
};`;

const BACKSPACE_OR_DELETE = `backspace_or_delete: backspace_or_delete {
  compatible = "zmk,behavior-mod-morph";
  #binding-cells = <0>;
  bindings = <&kp BACKSPACE>, <&kp DELETE>;
  mods = <(MOD_RSFT)>;
};`;

function corneWithNativeThumb(): Layout {
  const corne = getBoard("foostan/corne").definition;
  const bindings: Binding[] = Array.from({ length: corne.keyCount }, () => none);
  const letters = "QWERTYUIOPASDFGHJKLZXCVBNM";
  const slots = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16, 17, 18, 19, 20, 21, 25, 26, 27, 28, 29, 30, 31];
  for (let i = 0; i < letters.length; i++) bindings[slots[i]!] = k(letters[i]!);
  bindings[38] = { kind: "native", firmware: "zmk", source: "&layer_on_hold 2 SPACE", label: "Space/OSL2" };
  bindings[39] = { kind: "native", firmware: "zmk", source: "&layer_on_hold 2 ENTER", label: "Enter/OSL2" };
  bindings[11] = { kind: "native", firmware: "zmk", source: "&backspace_or_delete", label: "Bspc/Del" };
  return {
    schemaVersion: 1,
    boardId: "foostan/corne",
    firmware: "zmk",
    layers: [{ id: "layer-0", name: "Base", bindings }],
    combos: [],
    macros: [],
    tapDances: [],
    conditionalLayers: [],
    holdTapProfiles: [],
    settings: [],
    passthrough: [
      { firmware: "zmk", file: "keymap.dtsi", anchor: "behavior:layer_on_hold", source: LAYER_ON_HOLD, refersToLayerIndices: false },
      { firmware: "zmk", file: "keymap.dtsi", anchor: "behavior:backspace_or_delete", source: BACKSPACE_OR_DELETE, refersToLayerIndices: false },
    ],
  };
}

describe("native tap keycode resolution across typing lab and ergonomics", () => {
  test("resolves custom ZMK hold-tap, mod-morph and QMK native tap keycodes", () => {
    const layout = corneWithNativeThumb();
    const kept = keptDefinitions(layout.passthrough);
    expect(nativeTapCode({ kind: "native", firmware: "zmk", source: "&layer_on_hold 2 SPACE", label: "Space" }, kept)).toBe("SPACE");
    expect(nativeTapCode({ kind: "native", firmware: "zmk", source: "&layer_on_hold 2 ENTER", label: "Enter" }, kept)).toBe("ENTER");
    expect(nativeTapCode({ kind: "native", firmware: "zmk", source: "&backspace_or_delete", label: "Bspc" }, kept)).toBe("BACKSPACE");
    expect(nativeTapCode({ kind: "native", firmware: "qmk", source: "LT(2, KC_SPC)", label: "Space" }, kept)).toBe("SPACE");
    expect(nativeTapCode({ kind: "native", firmware: "qmk", source: "MT(MOD_LSFT, KC_ENT)", label: "Enter" }, kept)).toBe("ENTER");
  });

  test("typing lab recognises Space on a native ZMK hold-tap with zero false typos", () => {
    const corne = getBoard("foostan/corne").definition;
    const layout = corneWithNativeThumb();
    const where = positionsByCode(layout);
    expect(where.get("SPACE")).toEqual([38]);
    expect(where.get("ENTER")).toEqual([39]);
    expect(where.get("BACKSPACE")).toEqual([11]);

    const passage = { id: "p1", title: "Spaces", why: "Check", steps: [{ kind: "text" as const, text: "a b" }] };
    const intent = intentSteps(passage, layout, corne);
    expect(intent.skipped).toEqual([]);
    expect(intent.steps.map((s) => s.positions)).toEqual([[13], [38], [29]]);

    const presses = [
      { index: 0, position: 13, downAt: 0, upAt: 50 },
      { index: 1, position: 38, downAt: 100, upAt: 150 },
      { index: 2, position: 29, downAt: 200, upAt: 250 },
    ];
    const aligned = align(presses, intent.steps);
    expect(physicalDifferences(aligned, presses)).toEqual([]);

    const reports = [
      { kind: "keyboard" as const, at: 10, mods: [], keys: ["A"] },
      { kind: "keyboard" as const, at: 50, mods: [], keys: [] },
      { kind: "keyboard" as const, at: 155, mods: [], keys: ["SPACE"] },
      { kind: "keyboard" as const, at: 165, mods: [], keys: [] },
      { kind: "keyboard" as const, at: 210, mods: [], keys: ["B"] },
      { kind: "keyboard" as const, at: 250, mods: [], keys: [] },
    ];
    expect(outcomeDifferences(layout, aligned, presses, reports)).toEqual([]);
  });

  test("static ergonomics weights native Space on thumb using SPACE frequency", () => {
    const corne = getBoard("foostan/corne").definition;
    const layout = corneWithNativeThumb();
    const ergo = analyseErgonomics(corne, layout);
    const thumb = ergo?.fingers.find((f) => f.finger === "left-thumb");
    expect(thumb?.sharePct).toBeGreaterThan(10);
  });
});
