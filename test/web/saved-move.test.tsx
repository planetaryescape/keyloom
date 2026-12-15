import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { applyOps } from "../../src/layout/apply-ops.ts";
import type { ChangeOp } from "../../src/layout/change.ts";
import { affectedSlots, savedKeys } from "../../src/web/editor/saved-slots.ts";
import { SavedMove } from "../../src/web/editor/SavedMove.tsx";
import { key, tiny } from "../helpers/tiny.ts";

const a = { layerId: "base", position: 0 };
const b = { layerId: "num", position: 3 };
const controls = { point: () => {}, open: () => {} };

test("a saved swap names each key on the layer where it is now", () => {
  const swap = { op: "swapBindings", a, b } as const;
  const result = applyOps(tiny(), [swap]);
  if (!result.ok) throw new Error("Expected the swap to apply");
  const html = renderToStaticMarkup(<SavedMove keys={swap} layout={result.layout} {...controls} />);
  expect(html).toContain('aria-label="Open A on Numbers"');
  expect(html).toContain('aria-label="Open 4 on Base"');
  const undo = renderToStaticMarkup(<SavedMove keys={swap} layout={tiny()} {...controls} />);
  expect(undo).toContain('aria-label="Open A on Base"');
  expect(undo).toContain('aria-label="Open 4 on Numbers"');
});

test("a replacement only opens its destination and a timing change never claims a new binding", () => {
  const render = (code: string) => renderToStaticMarkup(<SavedMove keys={{ op: "setBinding", at: a, before: key(code) }} layout={tiny()} {...controls} />);
  const html = render("B");
  expect(html).toContain('aria-label="Changed from B"');
  expect(html).toContain('aria-label="Open A on Base"');
  expect(html.match(/<button/g)).toHaveLength(1);
  expect(render("A")).toBe("");
});

test("an all-layer combo signals both keys, and only an existing combo can reopen", () => {
  const layout = tiny();
  const combo = layout.combos[0]!;
  const ops: ChangeOp[] = [{ op: "removeCombo", comboId: combo.id }, { op: "dropFunction", function: "layer:momentary:nav", reason: "Removed" }];
  const slots = affectedSlots(layout, [], ops);
  expect(slots).toEqual(["base", "num", "nav"].flatMap((layerId) => [0, 1].map((position) => ({ layerId, position }))));
  const keys = savedKeys(layout, slots, ops)!;
  expect(keys).toEqual({ op: "combo", combo });
  const render = (combos = layout.combos) => renderToStaticMarkup(
    <SavedMove keys={keys} layout={tiny({ combos })} openCombo={() => {}} {...controls} />
  );
  expect(render([])).toContain("Combo removed");
  expect(render([])).not.toContain("button");
  expect(render()).toContain('aria-label="Open combo A + B →');
  expect(render([{ ...combo, output: key("Z") }])).toContain('aria-label="Open combo A + B → Z"');
});

test("a combo change signals the old and new positions once on the affected layers", () => {
  const old = { ...tiny().combos[0]!, layerIds: ["base"], output: key("C") };
  const layout = tiny({ combos: [old] });
  const combo = { ...old, positions: [1, 3], layerIds: ["base", "num"] };
  const edit: ChangeOp = { op: "upsertCombo", combo };
  const slots = affectedSlots(layout, [b], [edit]);
  expect(slots).toHaveLength(5);
  expect(slots).toContainEqual(a);
  expect(slots).toContainEqual(b);
  expect(slots.filter((slot) => slot.layerId === "base").map((slot) => slot.position).sort()).toEqual([0, 1, 3]);
  expect(slots.filter((slot) => slot.layerId === "num").map((slot) => slot.position).sort()).toEqual([1, 3]);
  expect(savedKeys(layout, slots, [edit])).toEqual({ op: "combo", combo });
  expect(savedKeys(layout, slots, [edit, { op: "setBinding", at: b, binding: key("Z") }])).toBeUndefined();
});

test("a proposal covering more than one edit uses its final combo and layer scope", () => {
  const layout = tiny({ combos: [] });
  const combo = { ...tiny().combos[0]!, output: key("C") };
  const edits: ChangeOp[] = [
    { op: "upsertCombo", combo },
    { op: "upsertCombo", combo: { ...combo, positions: [0, 3] } },
    { op: "removeLayer", layerId: "nav" },
    { op: "addLayer", layer: { id: "second", name: "Second" }, afterLayerId: "num" },
  ];
  const slots = affectedSlots(layout, [], edits);
  expect(slots).toHaveLength(6);
  expect(slots.some((slot) => slot.layerId === "nav" || slot.position === 1)).toBe(false);
  expect(slots).toContainEqual({ layerId: "second", position: 3 });
  expect(savedKeys(layout, slots, edits)).toBeUndefined();
});
