import { Pencil } from "lucide-react";
import { keyName, keyPlace } from "../../boards/key-names.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { Layout } from "../../layout/schema.ts";
import { bindingLegend } from "../../layout/legend.ts";
import type { ReviewKey } from "../../validation/review-item.ts";
import { layerName } from "../chat/proposal-facts.ts";
import { physicalKeyName } from "../card/card-words.ts";
import { KeySample } from "../keyboard/KeySample.tsx";

export function ReviewKeys({ slots, board, layout, geometry, onEdit, entryLayer }: {
  slots: readonly ReviewKey[];
  board: BoardDefinition;
  layout: Layout;
  geometry: Geometry;
  onEdit: (slot: ReviewKey) => void;
  entryLayer?: string | undefined;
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
  const layer = layout.layers.find((candidate) => candidate.id === keys[0]?.layerId);
  const letters = keys.flatMap((slot) => {
    const binding = layer?.bindings[slot.position];
    if (!binding || binding.kind !== "holdTap" || binding.tap.mods?.length || binding.tap.macroId || !/^[A-Z]$/.test(binding.tap.code)) return [];
    return [{ slot, legend: bindingLegend(binding, layout) }];
  });
  if (!multiple && keys.length <= 10 && new Set(letters.map(({ legend }) => legend.tap)).size === keys.length) {
    return (
      <div className="br-letter-keys" role="group" aria-label="Edit an affected key">
        {(["left", "right"] as const).map((hand) => {
          const caps = letters.filter(({ slot }) => board.hands.left.includes(slot.position) === (hand === "left"));
          if (!caps.length) return null;
          return <div key={hand}>{caps.map(({ slot, legend }) => {
            const name = keyName(board, layout, slot, { geometry });
            return <button type="button" key={slot.position} aria-label={`Edit ${legend.tap}`} aria-description={name} title={name} onClick={() => onEdit(slot)}>
              <span aria-hidden="true"><KeySample position={slot.position} unit={48} tone={legend.kind} legend={legend} /></span>
            </button>;
          })}</div>;
        })}
      </div>
    );
  }
  const edit = (slot: ReviewKey) => {
    const name = keyName(board, layout, slot, { geometry });
    const place = physicalKeyName(board.physicalKeys?.[slot.position]) ?? keyPlace(board, slot.position, geometry);
    return (
      <button type="button" className="br-edit-key" key={`${slot.layerId}:${slot.position}`} onClick={() => onEdit(slot)} aria-description={name} title={name}>
        <Pencil size={13} aria-hidden="true" />
        {entryLayer && keys.length === 1
          ? <span>Edit the key that opens {layerName(layout, entryLayer)}</span>
          : <span>Edit {place}{multiple ? ` · ${layerName(layout, slot.layerId)}` : ""}</span>}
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
