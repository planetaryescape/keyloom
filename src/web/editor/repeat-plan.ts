// "Repeat last change on selection" worked out for the panel (09, D-061): the editor's last change,
// reduced to a transform (src/layout/repeat.ts) and applied to each selected key. Pure, so the
// rules are tested without a browser.
import { bindingLegend } from "../../layout/legend.ts";
import type { ChangeOp } from "../../layout/change.ts";
import { applyRepeat, repeatTransform, type RepeatTransform } from "../../layout/repeat.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { layerDisplayName } from "../../layout/cap-words.ts";
import type { ValidationResult } from "../../validation/result.ts";
import { layerName } from "../../validation/words.ts";
import { keyPressTitle, modWords } from "../card/card-words.ts";
import { functionName } from "./function-label.ts";
import { keyName, type Placement } from "./lost-functions.ts";
import { sameSlot } from "./move-ops.ts";

/** What the editor last applied to one key. */
export type LastChange = { layerId: string; position: number; before: Binding; after: Binding };

export type RepeatRow =
  | { position: number; kind: "change"; before: Binding; after: Binding }
  | { position: number; kind: "same" }
  | { position: number; kind: "skip"; reason: string };

type RepeatBinding = Extract<ChangeOp, { op: "setBinding" }>;
export type RepeatPlan = { transform: RepeatTransform | null; rows: RepeatRow[]; ops: RepeatBinding[] };

export function planRepeat(layout: Layout, layerId: string, positions: readonly number[], last: LastChange): RepeatPlan {
  const transform = repeatTransform(last.before, last.after);
  const layer = layout.layers.find((l) => l.id === layerId);
  if (transform === null || layer === undefined) return { transform, rows: [], ops: [] };
  const rows = [...positions].sort((a, b) => a - b).map((position): RepeatRow => {
    const before = layer.bindings[position];
    if (before === undefined) return { position, kind: "skip", reason: "this layer has no such key" };
    const outcome = applyRepeat(transform, before);
    if ("skip" in outcome) return { position, kind: "skip", reason: outcome.skip };
    if ("unchanged" in outcome) return { position, kind: "same" };
    return { position, kind: "change", before, after: outcome.binding };
  });
  const ops = rows.flatMap((row): RepeatBinding[] => (row.kind === "change" ? [{ op: "setBinding", at: { layerId, position: row.position }, binding: row.after }] : []));
  return { transform, rows, ops };
}

export function repeatOps(plan: RepeatPlan, moved: readonly Placement[], drops: ReadonlySet<string>, reason: string): ChangeOp[] {
  return [
    ...plan.ops,
    ...moved.map((move): ChangeOp => ({ op: "setBinding", at: move.slot, binding: move.binding })),
    ...Array.from(drops, (fn): ChangeOp => ({ op: "dropFunction", function: fn, reason })),
  ];
}

export function remainingKeys(layout: Layout, diff: ValidationResult["diff"]): string[] {
  const notes = new Set<string>();
  for (const entry of diff.displaced) {
    const { from, to } = entry;
    if (!to || diff.changed.some((slot) => sameSlot(slot, to))) continue;
    const where = to.position === from.position ? layerName(layout, to.layerId) : keyName(layout, to);
    notes.add(`${functionName(entry.function, layout)} stays on ${where}.`);
  }
  return [...notes];
}

/** The sentence under the panel's title: what the last change was, and what repeating it means. */
export function repeatMeaning(layout: Layout, transform: RepeatTransform): string {
  switch (transform.kind) {
    case "rewrap": {
      const { hold } = transform;
      const name = "mods" in hold ? modWords(hold.mods) : layerDisplayName(layout.layers.find((l) => l.id === hold.layerId)?.name ?? hold.layerId);
      return `Hold for ${name}. Keep each tap.`;
    }
    case "unwrap": return "Remove the holds. Keep each tap.";
    case "copy": return `Set each key to ${keyPressTitle(transform.binding, layout)}.`;
  }
}

/** The change set's summary, as it reads in the revision history. */
export function repeatSummary(layout: Layout, layerId: string, plan: RepeatPlan, moved: readonly Placement[] = [], drops: ReadonlySet<string> = new Set()): string {
  const layerName = layout.layers.find((l) => l.id === layerId)?.name ?? layerId;
  // The keys by what they print, never their numbers (D-279).
  const layer = layout.layers.find((l) => l.id === layerId);
  const ctx = { layers: layout.layers, macros: layout.macros, tapDances: layout.tapDances };
  const keys = plan.rows.flatMap((row) => {
    if (row.kind !== "change") return [];
    const binding = layer?.bindings[row.position];
    const tap = binding === undefined ? "" : bindingLegend(binding, ctx).tap;
    return [tap === "" ? "a blank key" : tap];
  });
  return [
    `${layerName}: repeated the last change on ${keys.join(", ")}`,
    ...moved.map((move) => `${functionName(move.function, layout)} moved to ${keyName(layout, move.slot)}`),
    ...Array.from(drops, (fn) => `Dropped ${functionName(fn, layout)}`),
  ].join(". ");
}
