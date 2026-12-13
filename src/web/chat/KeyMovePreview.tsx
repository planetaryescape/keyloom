import { ArrowRight } from "lucide-react";
import { keyPlace } from "../../boards/key-names.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import { describeKey } from "../../layout/describe.ts";
import type { Layout } from "../../layout/schema.ts";
import { ConfirmDialog } from "../configs/ConfigDialogs.tsx";
import { bindingSummary } from "../editor/draft.ts";
import { Cap } from "../keyboard/Cap.tsx";
import type { KeyMove } from "./key-move.ts";
import { layerName } from "./proposal-facts.ts";

export function KeyMovePreview({ move, board, geometry, layout, stale, onConfirm, onClose }: {
  move: KeyMove;
  board: BoardDefinition;
  geometry: Geometry | undefined;
  layout: Layout;
  stale: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { from, to, copy, layerId } = move;
  const index = layout.layers.findIndex((candidate) => candidate.id === layerId);
  const layer = layout.layers[index];
  const cap = (position: number) => {
    const face = describeKey(layout, index, position);
    return face && <Cap as="span" unit={46} width={1} tone={face.kind} legend={face.legend} style={{ width: 46, height: 46 }} />;
  };
  const change = (before: number, after: number) => {
    const a = layer?.bindings[before];
    const b = layer?.bindings[after];
    if (!a || !b) return null;
    const place = board.physicalKeys?.[before] ?? keyPlace(board, before, geometry);
    return (
      <div className="move-preview-row">
        <div className="transfer-pair" aria-hidden="true">{cap(before)}<ArrowRight size={15} />{cap(after)}</div>
        <div>
          <strong>{place}</strong>
          <p>{bindingSummary(a, layout)} <span aria-hidden="true">→</span><span className="sr-only"> changes to </span> {bindingSummary(b, layout)}</p>
        </div>
      </div>
    );
  };
  const blocked = stale || !layer?.bindings[from] || !layer.bindings[to];
  return (
    <ConfirmDialog
      title={blocked ? "Check the keys again" : `${copy ? "Copy" : "Swap"} on ${layerName(layout, layerId)}?`}
      lines={blocked ? ["The layout changed. Close this preview and check the keys again."] : [
        copy ? "This replaces every action on the second key. The first key stays the same." : "The keys will trade all their actions, including what happens when you hold them.",
      ]}
      blocked={blocked}
      extra={blocked ? null : <div className="move-preview">{copy ? null : change(from, to)}{change(to, from)}</div>}
      confirmLabel={copy ? "Copy key" : "Swap keys"}
      onConfirm={async () => onConfirm()}
      onClose={onClose}
    />
  );
}
