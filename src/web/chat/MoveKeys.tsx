import { ArrowLeftRight, ArrowRight } from "lucide-react";
import { keyPlace } from "../../boards/key-names.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { Slot } from "../../layout/change.ts";
import { describeKey } from "../../layout/describe.ts";
import { bindingLegend } from "../../layout/legend.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { macMeaning, physicalKeyName } from "../card/card-words.ts";
import { KeySample } from "../keyboard/KeySample.tsx";
import { useMediaQuery } from "../shell/useMediaQuery.ts";
import { moveAction, type KeyEdit } from "./key-move.ts";
import { layerName } from "./proposal-facts.ts";

export function movePlace(board: BoardDefinition, geometry: Geometry | undefined, position: number) {
  const physical = physicalKeyName(board.physicalKeys?.[position]);
  return physical ? `${physical} key` : keyPlace(board, position, geometry);
}

export function moveCap(layout: Layout, index: number, position: number, unit: number, replacement?: Binding) {
  const legend = replacement ? bindingLegend(replacement, layout) : describeKey(layout, index, position)?.legend;
  return legend && <KeySample position={position} unit={unit} tone={legend.kind} legend={legend} layer={layout.layers[index]} />;
}

export function MoveChange({ layout, board, geometry, at, source, replacement }: {
  layout: Layout;
  board: BoardDefinition;
  geometry: Geometry | undefined;
  at: Slot;
  source: Slot;
  replacement?: Binding | undefined;
}) {
  const index = layout.layers.findIndex((layer) => layer.id === at.layerId);
  const before = layout.layers[index]?.bindings[at.position];
  const after = replacement ?? layout.layers.find((layer) => layer.id === source.layerId)?.bindings[source.position];
  if (!before || !after) return null;
  return (
    <div className="move-preview-row">
      <div className="transfer-pair" aria-hidden="true">{moveCap(layout, index, at.position, 46)}<ArrowRight size={15} />{moveCap(layout, index, at.position, 46, after)}</div>
      <div>
        <strong>{movePlace(board, geometry, at.position)}{at.layerId !== source.layerId && ` · ${layerName(layout, at.layerId)}`}</strong>
        <p>{moveAction(before, layout)} <span aria-hidden="true">→</span><span className="sr-only"> changes to </span> {moveAction(after, layout)}</p>
      </div>
    </div>
  );
}

export function MoveKeys({ board, geometry, layout, move, compact: sheet }: {
  board: BoardDefinition;
  geometry: Geometry | undefined;
  layout: Layout;
  move: KeyEdit;
  compact: boolean;
}) {
  const compact = useMediaQuery("(max-height: 560px)") || sheet;
  const { layerId, from } = move;
  const index = layout.layers.findIndex((candidate) => candidate.id === layerId);
  const layer = layout.layers[index];
  const operation = move.kind === "remap" ? "Remap" : move.tapsOnly ? "Swap taps" : move.copy ? "Copy" : "Swap";
  const Arrow = move.kind === "remap" || move.copy ? ArrowRight : ArrowLeftRight;
  const note = move.kind === "remap" && move.binding.kind === "key" && move.binding.mods?.length
    ? macMeaning(move.binding.code, move.binding.mods, bindingLegend(move.binding, layout).tap)
    : null;
  const key = (position: number, replacement?: Binding) => {
    const binding = replacement ?? layer?.bindings[position];
    if (!binding) return null;
    const place = movePlace(board, geometry, position);
    return <div className="move-match-key">
      <span aria-hidden="true">{moveCap(layout, index, position, compact ? 46 : 84, replacement)}</span>
      <strong>{moveAction(binding, layout)}</strong>
      {!compact && <small>{move.kind === "remap" ? (replacement ? "After" : "Now") : place}</small>}
    </div>;
  };
  return (
    <div className="move-match" data-compact={compact}>
      <h3 className={compact ? "sr-only" : undefined}>{operation} on {layerName(layout, layerId)}</h3>
      <div className="move-match-keys">
        {key(from)}
        <Arrow size={compact ? 17 : 24} aria-hidden="true" />
        {move.kind === "remap" ? key(from, move.binding) : key(move.to)}
      </div>
      {note && !compact && <p className="chat-draft-hint">{note}</p>}
      {move.kind === "key-move" && move.tapsOnly && <p className="chat-draft-hint">Holds stay in place.</p>}
    </div>
  );
}
