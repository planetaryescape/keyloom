// Open combo from the delete-layer dialog never throws away a combo card's edits (#290 review).
import { expect, test } from "bun:test";
import { comboDraftWaits, draftFromCombo, keepComboDraft, openComboFromElsewhere } from "../../src/web/combos/ComboPane.tsx";
import type { Combo } from "../../src/layout/schema.ts";
import { key } from "../helpers/tiny.ts";

const combos: Combo[] = [
  { id: "c1", name: "Go", positions: [0, 1], layerIds: "all", output: key("A") },
  { id: "c2", name: "Quote", positions: [1, 2], layerIds: "all", output: key("Q") },
];

test("with no card open, or an unchanged one, the combo opens", () => {
  expect(openComboFromElsewhere(null, combos, "c1")).toBe("open");
  expect(openComboFromElsewhere(draftFromCombo(combos[1]!), combos, "c1")).toBe("open");
  expect(openComboFromElsewhere(draftFromCombo(combos[0]!), combos, "c1")).toBe("open");
});

test("a changed card shows itself for the same combo and blocks another one", () => {
  const edited = { ...draftFromCombo(combos[0]!), name: "Go now" };
  expect(openComboFromElsewhere(edited, combos, "c1")).toBe("show_draft");
  expect(openComboFromElsewhere(edited, combos, "c2")).toBe("blocked");
});

test("opening a key can release an unchanged combo but keeps its unfinished name, positions, output and timing", () => {
  const initial = draftFromCombo(combos[0]!);
  expect(keepComboDraft(null, combos)).toBeNull();
  expect(keepComboDraft(initial, combos)).toBeNull();
  for (const draft of [
    { ...initial, isNew: true }, { ...initial, output: null }, { ...initial, name: "Unfinished" },
    { ...initial, positions: [1, 2] }, { ...initial, timeoutMs: 90 }, { ...initial, layerIds: ["nav"] },
  ]) expect(keepComboDraft(draft, combos)).toBe(draft);
});

test("a combo still being made counts as changed", () => {
  const made = { id: "c9", isNew: true, name: "", positions: [0, 2], layerIds: "all" as const, output: null, timeoutMs: undefined };
  expect(openComboFromElsewhere(made, combos, "c1")).toBe("blocked");
});

test("the delete-layer dialog says which combo waits, in words, for one being made and one being changed (R5-13)", () => {
  const made = { id: "c9", isNew: true, name: "", positions: [0, 2], layerIds: "all" as const, output: null, timeoutMs: undefined };
  expect(comboDraftWaits(made)).toBe("The combo you're making isn't applied yet. Apply or close it before you open another combo.");
  expect(comboDraftWaits({ ...draftFromCombo(combos[0]!), name: "Go now" })).toBe("Your changes to the combo “Go now” aren't applied yet. Apply or close them before you open another combo.");
  expect(comboDraftWaits({ ...draftFromCombo(combos[0]!), name: " " })).toContain("the combo you're editing");
});
