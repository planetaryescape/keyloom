import { Pencil } from "lucide-react";
import { keyName, keyPlace } from "../../boards/key-names.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { Layout } from "../../layout/schema.ts";
import type { ReviewKey } from "../../validation/review-item.ts";
import { layerName } from "../chat/proposal-facts.ts";
import { physicalKeyName } from "../card/card-words.ts";

export function ReviewKeys({ slots, board, layout, geometry, onEdit }: {
  slots: readonly ReviewKey[];
  board: BoardDefinition;
  layout: Layout;
  geometry: Geometry;
  onEdit: (slot: ReviewKey) => void;
}) {
  const positions = new Set<string>();
  const keys = slots.filter(({ layerId, position }) => {
    const id = `${layerId}:${position}`;
    if (positions.has(id) || !geometry.keys[position] || !layout.layers.find((layer) => layer.id === layerId)?.bindings[position]) return false;
    positions.add(id);
    return true;
  });
  if (keys.length === 0) return null;
  const multiple = keys.some((key) => key.layerId !== keys[0]?.layerId);
  const edit = (slot: ReviewKey) => {
    const name = keyName(board, layout, slot, { geometry });
    const place = physicalKeyName(board.physicalKeys?.[slot.position]) ?? keyPlace(board, slot.position, geometry);
    return (
      <button type="button" className="br-edit-key" key={`${slot.layerId}:${slot.position}`} onClick={() => onEdit(slot)} aria-description={name} title={name}>
        <Pencil size={13} aria-hidden="true" />
        <span>Edit {place}{multiple ? ` · ${layerName(layout, slot.layerId)}` : ""}</span>
      </button>
    );
  };
  return (
    <div className="br-edit-keys">
      {keys.slice(0, 3).map(edit)}
      {keys.length > 3 && <details><summary>{keys.length - 3} more {keys.length === 4 ? "key" : "keys"}</summary>{keys.slice(3).map(edit)}</details>}
    </div>
  );
}
