import { ArrowLeftRight, ArrowRight } from "lucide-react";
import { keyPlace } from "../../boards/key-names.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import { describeKey } from "../../layout/describe.ts";
import { bindingLegend } from "../../layout/legend.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { physicalKeyName } from "../card/card-words.ts";
import { Cap } from "../keyboard/Cap.tsx";
import { moveAction, type KeyEdit } from "./key-move.ts";
import { layerName } from "./proposal-facts.ts";

export function moveCap(layout: Layout, index: number, position: number, unit: number, replacement?: Binding) {
  const legend = replacement ? bindingLegend(replacement, layout) : describeKey(layout, index, position)?.legend;
  return legend && <Cap as="span" unit={unit} width={1} tone={legend.kind} legend={legend} style={{ width: unit, height: unit }} />;
}

export function MoveKeys({ board, geometry, layout, move, compact }: {
  board: BoardDefinition;
  geometry: Geometry | undefined;
  layout: Layout;
  move: KeyEdit;
  compact: boolean;
}) {
  const { layerId, from } = move;
  const index = layout.layers.findIndex((candidate) => candidate.id === layerId);
  const layer = layout.layers[index];
  const operation = move.kind === "remap" ? "Remap" : move.copy ? "Copy" : "Swap";
  const Arrow = move.kind === "remap" || move.copy ? ArrowRight : ArrowLeftRight;
  const key = (position: number, replacement?: Binding) => {
    const binding = replacement ?? layer?.bindings[position];
    if (!binding) return null;
    const physical = physicalKeyName(board.physicalKeys?.[position]);
    const place = physical ? `${physical} key` : keyPlace(board, position, geometry);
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
    </div>
  );
}
