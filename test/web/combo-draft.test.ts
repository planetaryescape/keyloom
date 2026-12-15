import { expect, test } from "bun:test";
import type { Combo } from "../../src/layout/schema.ts";
import { draftFromCombo, keepComboDraft, refreshComboDraft } from "../../src/web/combos/combo-draft.ts";
import { comboLayer, comboSummary } from "../../src/web/combos/combo-ops.ts";
import { key, tiny } from "../helpers/tiny.ts";

const start: Combo = { id: "escape", name: "a + b", positions: [0, 1], layerIds: "all", output: key("ESCAPE"), timeoutMs: 40 };
const initial = draftFromCombo(start);
const layout = tiny({ combos: [start] });

test("a rename in one window carries forward a new timing and layer choice from the other", () => {
  const mine = { ...initial, name: "Cancel" };
  const saved = { ...start, timeoutMs: 63, layerIds: ["base"] };
  expect(refreshComboDraft(mine, start)).toBeNull();
  const update = refreshComboDraft(mine, saved);
  expect(update).toEqual({ conflict: null, merged: { ...draftFromCombo(saved), name: "Cancel" } });
  expect(keepComboDraft(initial, [saved])).toBeNull();
  expect(keepComboDraft(mine, [saved])).toBe(mine);
  expect(initial.timeoutMs).toBe(40);
  expect(saved.name).toBe("a + b");
});

test("each disputed field has its own choice and the others survive either choice", () => {
  const mine = { ...initial, name: "My name", output: key("C"), timeoutMs: 97 };
  const saved = { ...start, positions: [1, 3], name: "Saved name", timeoutMs: 63 };
  const first = refreshComboDraft(mine, saved);
  if (first?.conflict !== "name") throw new Error("Expected a name choice");
  const second = refreshComboDraft(first.mine, saved);
  if (second?.conflict !== "timeoutMs") throw new Error("Expected a timing choice");
  const final = refreshComboDraft(second.theirs, saved);
  expect(final).toEqual({ conflict: null, merged: { ...draftFromCombo(saved), name: "My name", output: key("C") } });
  expect(refreshComboDraft(second.mine, saved)).toEqual({ conflict: null, merged: { ...draftFromCombo(saved), name: "My name", output: key("C"), timeoutMs: 97 } });
});

test("a shared new value and a cleared timeout need no conflict choice", () => {
  const saved = { ...start, output: key("C") };
  const draft = { ...initial, output: key("C"), timeoutMs: undefined };
  expect(refreshComboDraft(draft, saved)).toEqual({ conflict: null, merged: { ...draftFromCombo(saved), timeoutMs: undefined } });
  expect(keepComboDraft({ ...initial, output: key("C") }, [saved])).toBeNull();
  expect(refreshComboDraft({ ...draft, isNew: true }, saved)).toBeNull();
});

test("the combo opens on a layer it works on and history names the edit", () => {
  const scoped = { ...start, layerIds: ["num", "nav"] };
  expect(comboLayer(layout, scoped, "base")).toBe(1);
  expect(comboLayer(layout, scoped, "nav")).toBe(2);
  expect(comboLayer(layout, start, "unknown")).toBe(0);
  expect(comboSummary(layout, start, "Removed")).toBe("Removed combo A + B → Esc");
  expect(comboSummary(layout, { ...start, timeoutMs: 63 }, "Changed")).toBe("Set the timing for A + B to 63 ms");
  expect(comboSummary(layout, { ...start, name: "Cancel" }, "Changed")).toBe("Renamed A + B to “Cancel”");
});
