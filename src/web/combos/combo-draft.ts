import { deepEqual } from "../../layout/equal.ts";
import type { Binding, Combo } from "../../layout/schema.ts";

export interface ComboDraft {
  id: string;
  isNew: boolean;
  source?: Combo;
  name: string;
  positions: number[];
  layerIds: Combo["layerIds"];
  output: Binding | null;
  timeoutMs: number | undefined;
}

export function draftFromCombo(combo: Combo): ComboDraft {
  return { ...combo, isNew: false, source: combo, positions: [...combo.positions], timeoutMs: combo.timeoutMs };
}

const fields = ["name", "positions", "layerIds", "output", "timeoutMs"] as const;
export type ComboField = (typeof fields)[number];

function takeField<K extends ComboField>(target: ComboDraft, key: K, from: ComboDraft) {
  target[key] = from[key];
}

export function refreshComboDraft(draft: ComboDraft, saved: Combo) {
  const source = draft.source;
  if (draft.isNew || !source || deepEqual(saved, source)) return null;
  const merged = draftFromCombo(saved);
  for (const field of fields) {
    if (deepEqual(draft[field], source[field]) || deepEqual(draft[field], saved[field])) continue;
    if (!deepEqual(saved[field], source[field])) {
      const current = { ...source, [field]: saved[field] };
      const mine = { ...draft, source: current };
      const theirs = { ...mine, [field]: saved[field] };
      return { conflict: field, mine, theirs };
    }
    takeField(merged, field, draft);
  }
  return { conflict: null, merged } as const;
}

export function keepComboDraft(draft: ComboDraft | null, combos: readonly Combo[]): ComboDraft | null {
  if (!draft || draft.isNew) return draft;
  const saved = combos.find((combo) => combo.id === draft.id);
  if (fields.every((key) => deepEqual(draft[key], draft.source?.[key]))) return null;
  return saved && fields.every((key) => deepEqual(draft[key], saved[key])) ? null : draft;
}
