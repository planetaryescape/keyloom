import type { Slot } from "../../layout/change.ts";

export type SavedSlots = {
  visible: readonly Slot[];
  awaiting?: { from: string; revisionId: string; slots: readonly Slot[] };
};

export function reconcileSavedSlots(state: SavedSlots, revisionId: string, synced: boolean): SavedSlots {
  const { awaiting, visible } = state;
  if (awaiting?.from === revisionId) return state;
  if (synced) return awaiting || visible.length ? { visible: [] } : state;
  if (!awaiting) return state;
  if (awaiting.revisionId !== revisionId) return { visible };
  const next = [...visible];
  for (const slot of awaiting.slots) {
    if (!next.some((other) => other.layerId === slot.layerId && other.position === slot.position)) next.push(slot);
  }
  return { visible: next };
}
