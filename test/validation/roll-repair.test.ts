import { describe, expect, test } from "bun:test";
import type { BoardDefinition } from "../../src/boards/schema.ts";
import type { Binding, Firmware, HoldTapProfile, Layout } from "../../src/layout/schema.ts";
import { reviewChecks } from "../../src/validation/review-checks.ts";
import { rollExample, rollRepair } from "../../src/validation/roll-repair.ts";
import { evaluate } from "../../src/validation/validate.ts";
import { key, tiny, tinyBoard } from "../helpers/tiny.ts";

function sample(firmware: Firmware = "zmk", options: HoldTapProfile["options"] = {}) {
  const board: BoardDefinition = { ...tinyBoard, firmware, hands: { left: [0, 1], right: [2, 3] }, rows: { home: [0, 1, 2, 3], thumb: [] } };
  const mod = (code: string): Binding => ({ kind: "holdTap", tap: { code }, hold: { mods: ["LSFT"] }, profileId: "hm" });
  const layout = tiny({
    firmware, combos: [], macros: [],
    layers: [{ id: "base", name: "Base", bindings: [mod("F"), key("G"), mod("SEMICOLON"), mod("J")] }],
    holdTapProfiles: [{ id: "hm", name: "Home", firmware, options }],
  });
  return { board, layout, mod };
}

const rolls = (board: BoardDefinition, layout: Layout) =>
  reviewChecks(board, layout).items.find((i) => i.code === "homerow_same_hand_mods");

function repair({ board, layout }: ReturnType<typeof sample>) {
  const item = rolls(board, layout)!;
  const change = rollRepair(board, layout, item);
  expect(change).not.toBeNull();
  expect(rollExample(board, layout, item)).toEqual(change!.example);
  const { result, after } = evaluate(board, layout, change!.ops);
  expect(result.errors).toEqual([]);
  expect(result.diff.displaced).toEqual([]);
  expect(result.diff.dropped).toEqual([]);
  expect(rolls(board, after!)).toBeUndefined();
  return { change: change!, after: after! };
}

describe("Local home row preview", () => {
  test("splits a shared ZMK profile by hand without retuning the semicolon or losing a custom trigger restriction", () => {
    const original = { flavor: "balanced", bindings: "&kp &kp", "tapping-term-ms": 280, "quick-tap-ms": 175, "hold-trigger-on-release": true, "hold-trigger-key-positions": [0, 1, 3] };
    const world = sample("zmk", original);
    const before = structuredClone(world.layout);
    const { after, change } = repair(world);
    expect(world.layout).toEqual(before);
    expect(change.slots.map((s) => s.position)).toEqual([0, 3]);
    expect(change.example).toMatchObject({ first: 0, next: 1, letters: "fg", layerId: "base" });
    expect(change.term).toBe(280);
    expect(after.holdTapProfiles[0]).toEqual(before.holdTapProfiles[0]);
    expect(after.layers[0]!.bindings.slice(1, 3)).toEqual(before.layers[0]!.bindings.slice(1, 3));
    for (const pos of [0, 3]) {
      const binding = after.layers[0]!.bindings[pos]!;
      if (binding.kind !== "holdTap") throw new Error("Missing hold");
      expect(before.layers[0]!.bindings[pos]).toEqual({ ...binding, profileId: "hm" });
      const fresh = after.holdTapProfiles.find((p) => p.id === binding.profileId);
      expect(fresh?.options).toEqual({ ...original, "hold-trigger-key-positions": pos === 0 ? [3] : [0, 1] });
    }
  });

  test("leaves unrestricted thumbs available, and checks the other hand on press for hold-preferred", () => {
    const world = sample("zmk", { flavor: "hold-preferred", "tapping-term-ms": 212, "hold-trigger-on-release": true });
    world.board.rows.thumb = [2];
    const { after } = repair(world);
    const profiles = after.holdTapProfiles.slice(1);
    expect(profiles.map((p) => p.options["hold-trigger-key-positions"])).toEqual([[2, 3], [0, 1, 2]]);
    expect(profiles.every((p) => !p.options["hold-trigger-on-release"])).toBe(true);
  });

  test("copies the built-in mt defaults and avoids labels already used by macros or another profile", () => {
    const world = sample();
    world.layout.holdTapProfiles[0]!.id = "mt";
    for (const b of world.layout.layers[0]!.bindings) if (b.kind === "holdTap") b.profileId = "mt";
    world.layout.macros.push({ id: "kl_roll_left", name: "Existing macro", steps: [{ op: "tap", code: "A" }] });
    world.layout.holdTapProfiles.push({ id: "kl-roll-right", name: "Existing", firmware: "zmk", options: { "tapping-term-ms": 190 } });
    const { after } = repair(world);
    for (const p of after.holdTapProfiles.slice(2)) {
      expect(p.options).toMatchObject({ "tapping-term-ms": 200, flavor: "hold-preferred" });
      expect(["kl_roll_left", "kl_roll_right"]).not.toContain(p.id.replaceAll("-", "_"));
    }
  });

  test("keeps the names of imported ZMK behaviours, macros and nested labels free", () => {
    const world = sample();
    const keep = (anchor: string, source: string) => world.layout.passthrough.push({ firmware: "zmk", file: "glove80.keymap", anchor, source, refersToLayerIndices: false });
    keep("behavior:kl_roll_left", "kl_roll_left: custom { compatible = \"zmk,behavior-sticky-key\"; };");
    keep("macro:kl_roll_left_2", "kl_roll_left_2: custom_macro { compatible = \"zmk,behavior-macro\"; };");
    keep("root:extra", "extra { kl_roll_right: nested {}; };");
    keep("define:kl_roll_right_2", "#define kl_roll_right_2 1");
    const { after } = repair(world);
    expect(after.holdTapProfiles.slice(1).map((p) => p.id)).toEqual(["kl-roll-left-3", "kl-roll-right-3"]);
    expect(after.passthrough).toEqual(world.layout.passthrough);
  });

  test("tap-unless-interrupted decides on press, but keeps its custom timing for manual review", () => {
    const { board, layout } = sample("zmk", { flavor: "tap-unless-interrupted", "hold-trigger-key-positions": [2, 3], "hold-trigger-on-release": true });
    layout.layers[0]!.bindings[3] = key("J");
    const item = rolls(board, layout);
    expect(item).toBeDefined();
    expect(rollRepair(board, layout, item!)).toBeNull();
    delete layout.holdTapProfiles[0]!.options["hold-trigger-on-release"];
    expect(rolls(board, layout)).toBeUndefined();
  });

  test("a custom restriction with no remaining opposite-hand key has no automatic edit", () => {
    const { board, layout } = sample("zmk", { "hold-trigger-key-positions": [1] });
    expect(rollRepair(board, layout, rolls(board, layout)!)).toBeNull();
  });

  for (const flavor of ["hold-preferred", undefined]) {
    test(`opposite positions checked too late still warn with ${flavor ?? "no explicit flavor"}`, () => {
      const world = sample("zmk", { ...(flavor && { flavor }), "tapping-term-ms": 195, "hold-trigger-key-positions": [2, 3], "hold-trigger-on-release": true });
      world.layout.layers[0]!.bindings[3] = key("J");
      const { after, change } = repair(world);
      expect(change.example?.letters).toBe("fg");
      expect(after.holdTapProfiles.at(-1)?.options).toEqual({ ...(flavor && { flavor }), "tapping-term-ms": 195, "hold-trigger-key-positions": [2, 3] });
      world.layout.holdTapProfiles[0]!.options.flavor = "balanced";
      expect(rolls(world.board, world.layout)).toBeUndefined();
    });
  }

  test("a custom QMK handedness rule is left for manual review", () => {
    const { board, layout } = sample("qmk");
    layout.passthrough.push({ firmware: "qmk", anchor: "tail", file: "keymap.c", source: "bool get_chordal_hold(void) { return false; }", refersToLayerIndices: false });
    expect(rollRepair(board, layout, rolls(board, layout)!)).toBeNull();
  });

  test("a key outside the original triggers never demonstrates the problem", () => {
    const world = sample("zmk", { flavor: "balanced", "tapping-term-ms": 230, "hold-trigger-key-positions": [0, 3] });
    expect(repair(world).change.example).toBeNull();
  });

  test("names every QMK hold-tap it changes, including the unrelated one on another layer", () => {
    const world = sample("qmk", { CHORDAL_HOLD: false });
    world.layout.settings = [{ firmware: "qmk", key: "CHORDAL_HOLD", value: false }];
    world.layout.layers[0]!.bindings[2] = { kind: "layer", action: "momentary", layerId: "nav" };
    world.layout.layers.push({ id: "nav", name: "Nav", bindings: [key("A"), world.mod("SEMICOLON"), key("S"), key("Z")] });
    const { after, change } = repair(world);
    expect(change.slots).toEqual([{ layerId: "base", position: 0 }, { layerId: "base", position: 3 }, { layerId: "nav", position: 1 }]);
    expect(change.scope).toBe("layout");
    expect(after.layers).toEqual(world.layout.layers);
    expect(after.settings).toContainEqual({ firmware: "qmk", key: "CHORDAL_HOLD", value: true });
    expect(after.holdTapProfiles[0]?.options.CHORDAL_HOLD).toBe(true);
  });

  for (const [variant, next] of [["tap-hold-press", "tap-hold-opposite-hand"], ["tap-hold-release", "tap-hold-opposite-hand-release"], ["tap-hold", "tap-hold-tap-keys"]] as const) {
    test(`preserves the Kanata timings and the decision point of ${variant}`, () => {
      const options = { variant, "hold-ms": 235, "tap-repress-ms": 137, "require-prior-idle-ms": 79 };
      const world = sample("kanata", options);
      const { after, change } = repair(world);
      expect(change.term).toBe(235);
      expect(after.layers[0]!.bindings[2]).toEqual(world.layout.layers[0]!.bindings[2]);
      const expected: HoldTapProfile["options"] = { ...options, variant: next };
      if (next === "tap-hold-tap-keys") expected["tap-keys"] = "same-hand";
      expect(after.holdTapProfiles.at(-1)?.options).toEqual(expected);
    });
  }

  test("withholds a preview for stale, untrusted, incomplete or hidden findings", () => {
    const { board, layout } = sample();
    const item = rolls(board, layout)!;
    for (const v of [{ dismissedAt: 10 }, { source: "agent" as const }, { keys: [] }, { id: "unrelated" }, { code: "something-else" }]) {
      expect(rollRepair(board, layout, { ...item, ...v })).toBeNull();
      expect(rollExample(board, layout, { ...item, ...v })).toBeNull();
    }
    layout.layers[0]!.bindings[3] = key("J");
    expect(rollRepair(board, layout, item)).toBeNull();
    expect(rollExample(board, layout, item)).toBeNull();
  });

  test("does not promise two letters if those keys make a combo", () => {
    const world = sample("zmk", { flavor: "balanced", "tapping-term-ms": 249 });
    world.layout.combos = [{ id: "fg", name: "Esc", positions: [0, 1], layerIds: "all", output: key("ESCAPE") }];
    const { change } = repair(world);
    expect(change.example).toBeNull();
  });
});
