import { describe, expect, test } from "bun:test";
import type { Binding } from "../../src/layout/schema.ts";
import { validate } from "../../src/validation/validate.ts";
import { canDrop, lostFunctionsIn, splitLost } from "../../src/web/editor/lost-functions.ts";
import { planRepeat, remainingKeys, repeatMeaning, repeatOps, repeatSummary } from "../../src/web/editor/repeat-plan.ts";
import { tiny, tinyBoard } from "../helpers/tiny.ts";

const key = (code: string): Binding => ({ kind: "key", code });
const hold = (tap: string, mods: "LALT"[]): Binding => ({ kind: "holdTap", tap: { code: tap }, hold: { mods }, profileId: "p" });

describe("planRepeat", () => {
  const layout = tiny();
  const last = { layerId: "base", position: 0, before: key("A"), after: hold("A", ["LALT"]) };

  test("gives each selected key the hold with its own letter, as one op per key that changes", () => {
    const plan = planRepeat(layout, "base", [3, 1], last);
    expect(plan.rows.map((r) => r.position)).toEqual([1, 3]);
    expect(plan.ops).toEqual([
      { op: "setBinding", at: { layerId: "base", position: 1 }, binding: hold("B", ["LALT"]) },
      { op: "setBinding", at: { layerId: "base", position: 3 }, binding: hold("D", ["LALT"]) },
    ]);
  });

  test("a key with nothing of its own to keep is skipped with its reason, and makes no op", () => {
    const plan = planRepeat(layout, "base", [1, 2], last);
    expect(plan.rows[1]).toEqual({ position: 2, kind: "skip", reason: expect.stringContaining("no key of its own") });
    expect(plan.ops).toHaveLength(1);
  });

  test("a key that already matches is reported and left out of the ops", () => {
    const withHold = tiny({ layers: [{ id: "base", name: "Base", bindings: [key("A"), hold("B", ["LALT"]), key("C"), key("D")] }, ...tiny().layers.slice(1)] });
    const plan = planRepeat(withHold, "base", [1, 3], last);
    expect(plan.rows[0]).toEqual({ position: 1, kind: "same" });
    expect(plan.ops).toHaveLength(1);
  });

  test("an edit that changed nothing has no transform and no ops", () => {
    expect(planRepeat(layout, "base", [1], { ...last, after: last.before })).toEqual({ transform: null, rows: [], ops: [] });
  });

  test("the summary names the keys by what they print (D-279)", () => {
    const plan = planRepeat(layout, "base", [1, 3], last);
    expect(repeatSummary(layout, "base", plan)).toBe("Base: repeated the last change on B, D");
  });

  test("a hold keeps each tap, a copy replaces it and a layer has a name", () => {
    expect(repeatMeaning(layout, { kind: "copy", binding: key("R") })).toBe("Set each key to R.");
    expect(repeatMeaning(layout, { kind: "rewrap", hold: { mods: ["LALT"] }, profileId: "p" })).toBe("Hold for Option. Keep each tap.");
    expect(repeatMeaning(layout, { kind: "rewrap", hold: { layerId: "num" }, profileId: "p" })).toBe("Hold for Numbers. Keep each tap.");
    expect(repeatMeaning(layout, { kind: "unwrap" })).toBe("Remove the holds. Keep each tap.");
  });

  test("the selected keys, a new home and only the allowed loss pass the same check together", () => {
    const unique = tiny();
    const nav = unique.layers.find((layer) => layer.id === "nav");
    if (!nav) throw new Error("Nav is missing");
    nav.bindings = [key("A"), key("A"), { kind: "transparent" }, key("A")];
    const plan = planRepeat(unique, "base", [0, 1, 3], { ...last, before: key("C"), after: key("A") });
    const reason = repeatSummary(unique, "base", plan);
    const move = { function: "key:B", binding: key("B"), slot: { layerId: "nav", position: 0 } };
    const unresolved = validate(tinyBoard, unique, repeatOps(plan, [move], new Set(), reason));
    expect(unresolved.ok).toBe(false);
    expect(lostFunctionsIn(unresolved).map((lost) => lost.function)).toEqual(["key:D"]);
    const drops = new Set(["key:D"]);
    const ops = repeatOps(plan, [move], drops, reason);
    const checked = validate(tinyBoard, unique, ops);
    expect(checked.ok).toBe(true);
    expect(checked.diff.changed).toEqual([{ layerId: "base", position: 1 }, { layerId: "base", position: 3 }, move.slot]);
    expect(checked.diff.dropped).toEqual([{ function: "key:D", reason }]);
    expect(remainingKeys(unique, checked.diff)).toEqual([]);
    expect(repeatSummary(unique, "base", plan, [move], drops)).toBe("Base: repeated the last change on B, D. B moved to the A key on Nav. Dropped D");
  });

  test("an unchanged copy at the same position on another layer only needs the layer name", () => {
    const changes = planRepeat(layout, "base", [1, 3], { ...last, after: key("R") });
    const checked = validate(tinyBoard, layout, changes.ops);
    expect(remainingKeys(layout, checked.diff)).toEqual(["B stays on Nav.", "D stays on Nav."]);
  });

  test("a selection that would cut off a layer only offers to move its switch", () => {
    const plan = planRepeat(layout, "base", [1, 2], { ...last, after: key("R") });
    const checked = validate(tinyBoard, layout, plan.ops);
    const { direct, collateral } = splitLost(lostFunctionsIn(checked), plan.ops.map((op) => op.at));
    expect(direct).toHaveLength(1);
    expect(collateral.length).toBeGreaterThan(0);
    expect(direct.map((lost) => canDrop(lost, layout, checked))).toEqual([false]);
  });
});
