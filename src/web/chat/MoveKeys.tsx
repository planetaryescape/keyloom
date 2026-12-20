import { ArrowLeftRight, ArrowRight } from "lucide-react";
import { keyPlace } from "../../boards/key-names.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { Slot } from "../../layout/change.ts";
import { describeKey, keyWords } from "../../layout/describe.ts";
import { bindingLegend } from "../../layout/legend.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { macMeaning, physicalKeyName } from "../card/card-words.ts";
import { KeySample } from "../keyboard/KeySample.tsx";
import { useMediaQuery } from "../shell/useMediaQuery.ts";
import { heldAction, holdTiming, moveAction, moveTitle, type KeyEdit } from "./key-move.ts";
import { holdCopy, isCopy } from "../editor/move-ops.ts";
import { keyLabel, layerName } from "./proposal-facts.ts";

export function movePlace(board: BoardDefinition, geometry: Geometry | undefined, position: number) {
  const physical = physicalKeyName(board.physicalKeys?.[position]);
  return physical ? `${physical} key` : keyPlace(board, position, geometry);
}

export function moveCap(layout: Layout, index: number, position: number, unit: number, replacement?: Binding) {
  const legend = replacement ? bindingLegend(replacement, layout) : describeKey(layout, index, position)?.legend;
  return legend && <KeySample position={position} unit={unit} tone={legend.kind} legend={legend} layer={layout.layers[index]} />;
}

type MoveChangeProps = {
  layout: Layout;
  board: BoardDefinition;
  geometry: Geometry | undefined;
  at: Slot;
  source: Slot;
  replacement?: Binding | undefined;
  holdOnly?: boolean;
};

function moveWords({ layout, board, at, replacement, holdOnly }: MoveChangeProps, before: Binding, after: Binding) {
  const arrow = <> <span aria-hidden="true">→</span><span className="sr-only"> changes to </span> </>;
  if (holdOnly && after.kind === "holdTap" && before.kind === "holdTap") {
    const previous = heldAction(before, layout);
    const next = heldAction(after, layout);
    return <p>{keyLabel(layout, at)} on tap<br />
      {previous === next ? <>Hold for {next}</> : <>{previous}{arrow}{next}</>}
      {before.profileId !== after.profileId && <><br />{holdTiming(before, layout, board)}{arrow}{holdTiming(after, layout, board)}</>}
    </p>;
  }
  if (holdOnly && before.kind === "key" && !before.mods?.length) return <p>{moveAction(after, layout)}</p>;
  if (replacement?.kind === "holdTap" && before.kind === "holdTap") {
    return <p>Tap {keyWords(before.tap.code)}{arrow}{keyWords(replacement.tap.code)}<br />Hold for {heldAction(before, layout)}</p>;
  }
  return <p>{moveAction(before, layout)}{arrow}{moveAction(after, layout)}</p>;
}

export function MoveChange(props: MoveChangeProps) {
  const { layout, board, geometry, at, source, replacement } = props;
  const index = layout.layers.findIndex((layer) => layer.id === at.layerId);
  const before = layout.layers[index]?.bindings[at.position];
  const after = replacement ?? layout.layers.find((layer) => layer.id === source.layerId)?.bindings[source.position];
  if (!before || !after) return null;
  return (
    <div className="move-preview-row">
      <div className="transfer-pair" aria-hidden="true">{moveCap(layout, index, at.position, 46)}<ArrowRight size={15} />{moveCap(layout, index, at.position, 46, after)}</div>
      <div>
        <strong>{movePlace(board, geometry, at.position)}{at.layerId !== source.layerId && ` · ${layerName(layout, at.layerId)}`}</strong>
        {moveWords(props, before, after)}
      </div>
    </div>
  );
}

function moveHint(move: KeyEdit, layout: Layout) {
  if (move.kind === "key-move") {
    if (move.mode === "copyHold") return "Keep the tap. Copy the hold and timing.";
    return move.mode === "swapTaps" ? "Holds stay in place." : null;
  }
  const { binding } = move;
  return binding.kind === "key" && binding.mods?.length
    ? macMeaning(binding.code, binding.mods, bindingLegend(binding, layout).tap)
    : null;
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
  const operation = move.kind === "remap" ? "Remap" : moveTitle[move.mode];
  const Arrow = move.kind === "remap" || isCopy(move.mode) ? ArrowRight : ArrowLeftRight;
  const copy = move.kind === "key-move" && move.mode === "copyHold"
    ? holdCopy(layout, { layerId, position: from }, { layerId, position: move.to }) : null;
  const note = compact && move.kind === "remap" ? null : moveHint(move, layout);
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
        {move.kind === "remap" ? key(from, move.binding) : key(move.to, copy?.after)}
      </div>
      {note && <p className="chat-draft-hint">{note}</p>}
    </div>
  );
}
