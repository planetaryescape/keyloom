import { describe, expect, test } from "bun:test";
import type { Binding, Layout } from "../../src/layout/schema.ts";
import { layerReturn } from "../../src/validation/layer-return.ts";
import { reviewChecks } from "../../src/validation/review-checks.ts";
import { layerTrap } from "../../src/validation/rules.ts";
import { validate } from "../../src/validation/validate.ts";
import { key, T, tiny, tinyBoard } from "../helpers/tiny.ts";

const board = { ...tinyBoard, firmware: "zmk" } as const;
const back: Binding = { kind: "layer", action: "to", layerId: "base" };
const toggle: Binding = { kind: "layer", action: "toggle", layerId: "magic" };
const hold: Binding = { kind: "holdTap", tap: { code: "SPACE" }, hold: { layerId: "nav" }, profileId: "lt" };

function keyboard(): Layout {
  return tiny({
    firmware: "zmk",
    layers: [
      { id: "base", name: "Base", bindings: [hold, key("N2"), key("N3"), key("D")] },
      { id: "nav", name: "Nav", bindings: [T, toggle, back, T] },
      { id: "magic", name: "Magic", bindings: [T, T, T, key("F1")] },
    ],
    holdTapProfiles: [{ id: "lt", name: "Layer tap", firmware: "zmk", options: {} }],
    combos: [{ id: "esc", name: "Escape", positions: [1, 2], layerIds: "all", output: key("ESC") }],
  });
}

const finding = (doc: Layout) => reviewChecks(board, doc).items.find((item) => item.code === "layer_trap");

describe("a way back through a held layer", () => {
  test("keeps the warning and points to the two physical keys", () => {
    const doc = keyboard();
    expect(layerReturn(doc, "magic")).toEqual({ baseId: "base", viaId: "nav", hold: 0, tap: 2, waitMs: 200 });
    const item = finding(doc);
    expect(item?.title).not.toContain("has no way back");
    expect(item?.body).toContain("{key:base:0}");
    expect(item?.body).toContain("{key:base:2}");
    expect(item?.body).toContain("200 ms");
    expect(item?.body).toContain("{layer:nav}");
    expect(item?.keys).toEqual([{ layerId: "nav", position: 1 }]);
    expect(item?.id).toBe("check:layer_trap:magic:nav/1");
    expect(layerTrap(doc)).toHaveLength(1);
    expect(layerTrap(doc)[0]?.plain).not.toContain("no key that gets back");
    expect(validate(board, doc, []).warnings.some((w) => w.code === "layer_trap")).toBe(true);
  });

  test("takes the actual wait from the profile and never adds a timer to a plain layer key", () => {
    const doc = keyboard();
    doc.holdTapProfiles[0]!.options["tapping-term-ms"] = 315;
    expect(finding(doc)?.body).toContain("315 ms");
    doc.layers[0]!.bindings[0] = { kind: "layer", action: "momentary", layerId: "nav" };
    expect(layerReturn(doc, "magic")?.waitMs).toBe(0);
    expect(finding(doc)?.body).not.toContain(" ms");
  });

  test("uses the highest active layer at each key, including a helper above the problem layer", () => {
    const doc = keyboard();
    doc.layers[2]!.bindings[2] = { kind: "none" };
    expect(layerReturn(doc, "magic")).toBeUndefined();
    doc.layers = [doc.layers[0]!, doc.layers[2]!, doc.layers[1]!];
    expect(layerReturn(doc, "magic")?.tap).toBe(2);
    doc.layers[1]!.bindings[0] = key("Q");
    expect(layerReturn(doc, "magic")).toBeUndefined();
    expect(finding(doc)?.body).toContain("{key:nav:1}");
    expect(finding(doc)?.body).not.toContain("{key:base:");
  });

  test("the hold has to be independent of combo timing", () => {
    const doc = keyboard();
    doc.combos[0]!.positions = [0, 2];
    expect(layerReturn(doc, "magic")).toBeUndefined();
    doc.combos = [];
    const combo = { firmware: "zmk", file: "keymap", refersToLayerIndices: false, anchor: "combo:slow", source: "slow { key-positions = <1 2>; };" } as const;
    doc.passthrough = [combo];
    expect(layerReturn(doc, "magic")?.tap).toBe(2);
    for (const source of ["key-positions = <0 2>;", "key-positions = <SPACE 2>;", "key-positions = <0x0 2>;", "not modelled"]) {
      doc.passthrough = [{ ...combo, source }];
      expect(layerReturn(doc, "magic")).toBeUndefined();
    }
  });

  test("leaves out uncertain timing, native overrides, and conditional layers", () => {
    const doc = keyboard();
    const profile = doc.holdTapProfiles[0]!;
    for (const ms of [0, -1, 0.5, "280", 100000]) {
      profile.options = { "tapping-term-ms": ms };
      expect(layerReturn(doc, "magic")).toBeUndefined();
    }
    profile.options = { "hold-trigger-key-positions": [1, 2] };
    expect(layerReturn(doc, "magic")).toBeUndefined();
    profile.options = {};
    doc.passthrough = [{ firmware: "zmk", file: "keymap", refersToLayerIndices: false, anchor: "top:lt", source: "&lt { quick-tap-ms = <300>; };" }];
    expect(layerReturn(doc, "magic")).toBeUndefined();
    doc.passthrough = [{ firmware: "zmk", file: "keymap", refersToLayerIndices: false, anchor: "include:local", source: '#include "custom.dtsi"' }];
    expect(layerReturn(doc, "magic")).toBeUndefined();
    doc.passthrough = [];
    doc.conditionalLayers = [{ id: "more", ifLayerIds: ["nav", "magic"], thenLayerId: "extra" }];
    expect(layerReturn(doc, "magic")).toBeUndefined();
  });

  test("ambiguous profiles or layer numbers cannot identify a reliable hold", () => {
    const doc = keyboard();
    expect(layerReturn({ ...doc, holdTapProfiles: [...doc.holdTapProfiles, doc.holdTapProfiles[0]!] }, "magic")).toBeUndefined();
    expect(layerReturn({ ...doc, layers: [...doc.layers, doc.layers[1]!] }, "magic")).toBeUndefined();
  });

  test("declines a second hold on the same key, a toggle, an unsafe tap and a different firmware", () => {
    const doc = keyboard();
    expect(layerReturn({ ...doc, firmware: "qmk" }, "magic")).toBeUndefined();
    expect(layerReturn(doc, "missing")).toBeUndefined();
    doc.layers[1]!.bindings[2] = toggle;
    expect(layerReturn(doc, "magic")).toBeUndefined();
    doc.layers[1]!.bindings[0] = back;
    expect(layerReturn(doc, "magic")).toBeUndefined();
    doc.layers[1]!.bindings[2] = back;
    doc.layers[0]!.bindings[2] = { kind: "key", code: "Q", mods: ["LGUI"] };
    expect(layerReturn(doc, "magic")).toBeUndefined();
  });

  test("losing the guide leaves an existing warning in place and a new trap still blocks a save", () => {
    const doc = keyboard();
    const op = { op: "setBinding", at: { layerId: "magic", position: 2 }, binding: key("A") } as const;
    const edit = validate(board, doc, [op]);
    expect(edit.errors.some((e) => e.code === "layer_trap")).toBe(false);
    expect(edit.warnings.some((w) => w.code === "layer_trap")).toBe(true);
    doc.layers[2]!.bindings[2] = back;
    expect(finding(doc)).toBeUndefined();
    expect(validate(board, doc, [op]).errors.some((e) => e.code === "layer_trap")).toBe(true);
  });
});
