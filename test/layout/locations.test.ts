import { expect, test } from "bun:test";
import { layerEntrances, locateFunctions } from "../../src/layout/locations.ts";
import type { Layout } from "../../src/layout/schema.ts";
import { loadFixture } from "../server/fixture.ts";

const { document } = await loadFixture();
const layout: Layout = {
  ...document,
  layers: [
    { id: "base", name: "Base", bindings: [
      { kind: "key", code: "LEFT_ALT" },
      { kind: "holdTap", tap: { code: "S" }, hold: { mods: ["LALT"] }, profileId: "home" },
      { kind: "modifier", mods: ["RALT"] },
      { kind: "tapDance", tapDanceId: "press" },
    ] },
    { id: "nav", name: "Nav", bindings: [
      { kind: "transparent" }, { kind: "none" }, { kind: "modifier", mods: ["LALT"] }, { kind: "tapDance", tapDanceId: "missing" },
    ], sensorBindings: [{ kind: "rotation", clockwise: { kind: "key", code: "AUDIO_VOL_UP" }, counterclockwise: { kind: "key", code: "AUDIO_VOL_DOWN" } }] },
  ],
  tapDances: [{ id: "press", name: "Escape or Tab", tap: { kind: "key", code: "ESCAPE" }, doubleTap: { kind: "key", code: "TAB" }, tapThenHold: { kind: "key", code: "ESCAPE" } }],
  combos: [{ id: "pair", name: "Tab", positions: [0, 2], layerIds: ["base"], output: { kind: "key", code: "TAB" } }],
};

test("a modifier can be a key or a hold, never a transparent copy or the opposite hand", () => {
  const hits = locateFunctions(layout, ["mod:LALT"]);
  expect(hits).toEqual(locateFunctions(layout, ["key:LEFT_ALT"]));
  expect(hits.keys.map(({ layerId, position, gesture }) => [layerId, position, gesture])).toEqual([
    ["base", 0, "press"], ["base", 1, "hold"], ["nav", 2, "press"],
  ]);
  expect(locateFunctions(layout, ["mod:RALT"]).keys.map((k) => k.position)).toEqual([2]);
  expect(locateFunctions(layout, ["key:S"]).keys[0]?.gesture).toBe("tap");
});

test("one shortcut tap can be stored as a macro, but matching one step of a sequence is insufficient", () => {
  const tap = { op: "tap" as const, code: "N4", mods: ["LSFT" as const, "LGUI" as const] };
  const { keys } = locateFunctions({
    ...layout, layers: [{ id: "main", name: "Main", bindings: [{ kind: "macro", macroId: "capture" }, { kind: "macro", macroId: "two" }] }],
    macros: [{ id: "capture", name: "Screen", steps: [tap] }, { id: "two", name: "Again", steps: [tap, tap] }],
  }, ["key:N4+LSFT+LGUI"]);
  expect(keys.map((hit) => [hit.position, hit.fn])).toEqual([[0, "macro:capture"]]);
});

test("all matching gestures keep their real slot, including a dance without a hold", () => {
  const escape = locateFunctions(layout, ["key:ESCAPE"]);
  expect(escape.keys.map((k) => k.gesture)).toEqual(["tap", "tapThenHold"]);
  const tab = locateFunctions(layout, ["key:TAB"]);
  expect(tab.keys.map((k) => k.gesture)).toEqual(["doubleTap"]);
  expect(tab.combos).toEqual([{ combo: layout.combos[0]!, gesture: "press", fn: "key:TAB" }]);
  expect(locateFunctions(layout, ["key:AUDIO_VOL_DOWN"])).toEqual({
    keys: [], combos: [], turns: [{ sensor: 0, direction: "counterclockwise", layerId: "nav" }],
  });
});

test("a layer can open by a gesture or a combo even without a dedicated switch", () => {
  const jump = { kind: "layer", action: "toggle", layerId: "nav" } as const;
  const { keys, combos } = layerEntrances({
    ...layout, combos: [{ ...layout.combos[0]!, output: jump }],
    tapDances: [{ ...layout.tapDances[0]!, tapThenHold: jump }],
  }, "nav");
  expect(keys.map((key) => [key.position, key.gesture, key.fn])).toEqual([[3, "tapThenHold", "layer:toggle:nav"]]);
  expect(combos.map((hit) => hit.combo.positions)).toEqual([[0, 2]]);
});
