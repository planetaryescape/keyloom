import { expect, test } from "bun:test";
import { applyOps } from "../../src/layout/apply-ops.ts";
import { ChangeOpSchema } from "../../src/layout/change.ts";
import type { Binding } from "../../src/layout/schema.ts";
import { staleConflicts } from "../../src/layout/stale.ts";
import { keySearch } from "../../src/web/chat/key-search.ts";
import { planHolds } from "../../src/web/editor/move-ops.ts";
import { key, none, tinyLayout } from "../helpers/workload.ts";

const control: Binding = { kind: "holdTap", tap: { code: "D" }, hold: { mods: ["LCTL"] }, profileId: "home" };
const held = (code: string): Binding => ({ ...control, tap: { code } });
const setup = () => {
  const layout = tinyLayout([control, key("W"), key("E"), key("T")], [key("W"), none, key("R"), held("S")]);
  layout.holdTapProfiles = [{ id: "home", name: "Home row", firmware: "qmk", options: { "tapping-term-ms": 200 } }];
  return layout;
};
const from = { layerId: "base", position: 0 };
const to = { layerId: "base", position: 1 };
const copy = { op: "copyHold", from, to } as const;

test("asking for a hold never becomes a whole-key copy", () => {
  const search = keySearch(setup());
  const requests = ["Copy D's hold to W","Copy the hold from D to W","Copy just the hold on D onto W","Please copy D’s hold onto W.","Copy hold from D to W","Copy D hold to W"];
  expect(requests.map(phrase => search(phrase, "base", null, true))).toEqual(requests.map(() =>
    expect.objectContaining({ kind: "key-move", mode: "copyHold", from: 0, to: 1 })));
  expect(search("copy D to W", "base", null, true)).toMatchObject({ mode: "copy" });
  for (const phrase of ["Copy W's hold to D", "Copy D's hold to D", "Copy D's hold to W and swap E and T", "Copy D's hold to W?"]) {
    expect(search(phrase, "base", null, true)?.kind).not.toBe("key-move");
  }
});

test("an unavailable hold copy explains the exact keys and leaves the direction alone", () => {
  const doc = setup();
  doc.layers[0]!.bindings[2] = held("E");
  doc.layers[0]!.bindings[3] = { kind: "modifier", mods: ["LCTL"] };
  const search = keySearch(doc);
  const reason = (request: string, positions?: number[]) => search(request, "base", positions ? { layerId: "base", positions } : null, true);
  expect(reason("Copy W’s hold to D")).toEqual({ kind: "no-match", message: "W has no hold to copy. Hold D for Left Control." });
  expect(reason("Copy D’s hold to E")).toEqual({ kind: "no-match", message: "E already has the same hold and timing as D." });
  expect(reason("Copy D's hold to Left Control")).toEqual({ kind: "no-match", message: "Left Control has no tap to keep. Choose a key that types something." });
  expect(reason("Copy hold", [0, 2])).toEqual({ kind: "no-match", message: "These keys already share a hold and timing." });
  expect(reason("Copy hold", [1, 3])).toEqual({ kind: "no-match", message: "Neither selected key has a hold to copy." });
  expect(reason("Copy hold", [0, 3])).toEqual({ kind: "no-match", message: "Choose a second key with a tap to keep." });
  expect(reason("Copy just the hold", [1])).toEqual({ kind: "no-match", message: "Pick two keys, including one with a hold." });
  expect(reason("Should I copy the hold?", [1, 3])).toBeNull();
  expect(reason("Copy W's hold to D and swap E and T")).toBeNull();
});

test("a tap dance and a custom key keep their actions, and a macro keeps its tap", () => {
  const doc = setup();
  doc.tapDances.push({ id: "dance", name: "W twice", tap: { kind: "key", code: "W" }, doubleTap: { kind: "key", code: "E" } });
  doc.layers[0]!.bindings[1] = { kind: "tapDance", tapDanceId: "dance" };
  doc.layers[0]!.bindings[2] = { kind: "native", firmware: "qmk", source: "MY_KEY", label: "Custom" };
  doc.macros.push({ id: "address", name: "Address", steps: [{ op: "tap", code: "A" }] });
  doc.layers[0]!.bindings[3] = { kind: "macro", macroId: "address" };
  const search = keySearch(doc);
  for (const request of ["Copy D’s hold to W", "Copy W’s hold to D"]) {
    expect(search(request, "base", null, true)).toEqual({ kind: "no-match", message: "Open the tap dance to edit its hold separately." });
  }
  expect(search("Copy hold", "base", { layerId: "base", positions: [2, 0] }, true)).toMatchObject({ kind: "no-match", message: expect.stringContaining("custom action") });
  const plan = planHolds(doc, from, [to, { ...to, position: 2 }, { ...to, position: 3 }]);
  expect(plan?.skipped).toEqual([to, { ...to, position: 2 }]);
  expect(plan?.changes.map((change) => change.after.tap)).toEqual([{ code: "", macroId: "address" }]);
  expect(applyOps(doc, [copy])).toMatchObject({ ok: false, error: { message: expect.stringContaining("tap dance") } });
});

test("copying the hold to two positions shares timing, keeps taps and leaves the source intact", () => {
  const doc = setup();
  const second = { ...copy, to: { layerId: "symbols", position: 2 } };
  const changed = applyOps(doc, [ChangeOpSchema.parse(copy), ChangeOpSchema.parse(second)]);
  if (!changed.ok) throw Error("Expected a copy");
  expect(changed.layout.layers[0]?.bindings).toEqual([control, held("W"), key("E"), key("T")]);
  expect(changed.layout.layers[1]?.bindings).toEqual([key("W"), none, held("R"), held("S")]);
  expect(doc).toEqual(setup());
});

test("a changed source, target or shared timing makes a copy stale", () => {
  const before = setup();
  for (const index of [0, 1, 2]) {
    const next = setup();
    next.layers[0]!.bindings[index] = key("X");
    expect(staleConflicts(before, next, [copy])).toHaveLength(index === 2 ? 0 : 1);
  }
  const later = setup();
  later.holdTapProfiles[0]!.options["tapping-term-ms"] = 250;
  expect(staleConflicts(before, later, [copy])).toHaveLength(1);
});

test("copying from two selected keys asks which hold to keep when either could work", () => {
  const doc = setup();
  const selected = { layerId: "base", positions: [1, 0] };
  expect(keySearch(doc)("copy just the hold", "base", selected, true)).toMatchObject({ mode: "copyHold", from: 0, to: 1 });
  doc.layers[0]!.bindings[1] = { ...control, tap: { code: "W" }, hold: { layerId: "symbols" } };
  const request = keySearch(doc)("copy hold", "base", selected, true);
  if (request?.kind !== "choose-key") throw Error("Expected a choice of holds");
  expect(request.choose(1)).toMatchObject({ mode: "copyHold", from: 1, to: 0 });
  expect(request.choose(0)).toMatchObject({ mode: "copyHold", from: 0, to: 1 });
  expect(request.choose(3)).toBeNull();
  const result = applyOps(doc, [{ op: "copyHold", from: to, to: from }]);
  if (!result.ok) throw Error("Expected a layer hold");
  expect(result.layout.layers[0]?.bindings[0]).toEqual({ ...control, hold: { layerId: "symbols" } });
});

test("copying a hold never strips a chord or substitutes a tap for a missing destination", () => {
  const doc = setup();
  doc.layers[0]!.bindings[1] = { kind: "key", code: "C", mods: ["LGUI"] };
  const blank = { layerId: "symbols", position: 1 };
  const plan = planHolds(doc, from, [to, to, blank, from, { layerId: "symbols", position: 3 }]);
  expect(plan?.ops).toEqual([copy]);
  expect(plan?.same).toBe(2);
  expect(plan?.skipped).toEqual([blank]);
  expect(plan?.changes[0]?.after.tap).toEqual({ code: "C", mods: ["LGUI"] });
  for (const invalid of [{ ...copy, to: blank }, { ...copy, from: to }, { ...copy, to: { ...to, position: 9 } }]) {
    expect(applyOps(doc, [invalid]).ok).toBe(false);
  }
});

test("a timing change at a destination with a different profile is a conflict too", () => {
  const doc = setup();
  doc.holdTapProfiles.push({ id: "other", name: "Fast", firmware: "qmk", options: {} });
  doc.layers[0]!.bindings[1] = { ...control, profileId: "other", tap: { code: "W" } };
  const next = structuredClone(doc);
  next.holdTapProfiles[1]!.options["tapping-term-ms"] = 160;
  expect(staleConflicts(doc, next, [copy])).toHaveLength(1);
  expect(planHolds(doc, from, [to])?.ops).toEqual([copy]);
});
