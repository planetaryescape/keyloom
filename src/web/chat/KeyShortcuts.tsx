import { ArrowLeftRight, ArrowRight, Pencil } from "lucide-react";
import { useMemo } from "react";
import type { ChatSelection } from "../../api/http.ts";
import { keyPlace } from "../../boards/key-names.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { Slot } from "../../layout/change.ts";
import { bindingLegend } from "../../layout/legend.ts";
import type { Layout } from "../../layout/schema.ts";
import { physicalKeyName } from "../card/card-words.ts";
import { moveCap } from "./MoveKeys.tsx";
import { keyLabel, layerName, slotKey } from "./proposal-facts.ts";
import type { ChatDrafts } from "./useChat.ts";
import { keyMove, moveAction, moveBetween, type KeyMove } from "./key-move.ts";

function example(layout: Layout, layerId: string) {
  const layer = layout.layers.find((candidate) => candidate.id === layerId);
  if (!layer) return null;
  const letters = layer.bindings.flatMap((binding) =>
    binding.kind === "key" && !binding.mods?.length && /^[A-Z]$/.test(binding.code) ? [binding.code] : []);
  const [first, second] = letters.filter((code) => letters.indexOf(code) === letters.lastIndexOf(code));
  if (!first || !second) return null;
  const text = `Swap ${first} and ${second}`;
  const move = keyMove(text, layout, layerId, null);
  return move && { text, move, change: `Change ${first} to Escape` };
}

export function DraftKeys({ layout, slots, drafts, canSend, onEdit }: {
  layout: Layout;
  slots: readonly Slot[];
  drafts: ChatDrafts;
  canSend: boolean;
  onEdit: ((position: number, layerId: string) => void) | undefined;
}) {
  const complete = new Map(drafts.map((draft) => [slotKey(draft), draft.binding]));
  return <div className="composer-drafts">
    <div role="group" aria-label="Unfinished key edits">
      {slots.map((slot) => {
        const id = slotKey(slot);
        const before = keyLabel(layout, slot);
        const binding = complete.get(id);
        const after = binding && bindingLegend(binding, layout).tap;
        const name = layerName(layout, slot.layerId);
        return <button key={id} type="button" disabled={!onEdit} onClick={() => onEdit?.(slot.position, slot.layerId)}>
          <Pencil size={14} aria-hidden="true" />
          <strong>Resume {before}{after && after !== before ? ` → ${after}` : ""}</strong>
          <span>{name}{binding ? "" : " · Incomplete"}</span>
        </button>;
      })}
    </div>
    {canSend && drafts.length > 0 && <span>{drafts.length !== slots.length ? "Your message includes only complete drafts." : drafts.length === 1 ? "Your message includes this draft." : "Your message includes these drafts."}</span>}
  </div>;
}

export function KeyShortcuts({ layout, board, geometry, layerId, selection, compact, onEdit, onPreview, onExample }: {
  board: BoardDefinition;
  geometry: Geometry | undefined;
  compact: boolean;
  layout: Layout;
  layerId: string;
  selection: ChatSelection | null;
  onEdit: ((position: number) => void) | undefined;
  onPreview: (move: KeyMove) => void;
  onExample: (text: string) => void;
}) {
  const sample = useMemo(() => selection ? null : example(layout, layerId), [layout, layerId, selection]);
  const index = layout.layers.findIndex((candidate) => candidate.id === layerId);
  const layer = layout.layers[index];
  if (!layer || (selection && selection.layerId !== layerId)) return null;
  const unit = compact ? 34 : 40;
  const cap = (position: number) => moveCap(layout, index, position, unit);
  if (!selection) {
    return (
      <div className="chat-empty chat-intro">
        {compact ? <h3>Remap, swap or copy keys</h3> : <>
          <h3>What would you like to change?</h3>
          <p>Pick a key on {layerName(layout, layerId)}{sample && ` or type “${sample.change}”`}. Pick two to swap or copy.</p>
        </>}
        {sample && <button className="local-pair" type="button" onClick={() => onExample(sample.text)}>
          <span className="transfer-pair" aria-hidden="true">{cap(sample.move.from)}<ArrowLeftRight size={16} />{cap(sample.move.to)}</span>
          <span>Try “{sample.text}”</span><ArrowRight size={15} aria-hidden="true" />
        </button>}
      </div>
    );
  }
  const [a, b] = selection.positions;
  if (a === undefined || selection.positions.length > 2) return null;
  const binding = layer.bindings[a];
  if (!binding) return null;
  if (b === undefined) {
    return (
      <div className="chat-empty chat-intro">
        <h3>{moveAction(binding, layout)}</h3>
        <p>Choose another key to swap or copy.</p>
        {onEdit && <button type="button" className="local-pair" onClick={() => onEdit(a)}>
          {cap(a)}<span>Edit {keyLabel(layout, { layerId, position: a })}</span><Pencil size={15} aria-hidden="true" />
        </button>}
      </div>
    );
  }
  const swap = moveBetween(layout, layerId, a, b, false);
  if (!swap) return <p className="chat-draft-hint">These keys already do the same thing.</p>;
  const place = (position: number) => physicalKeyName(board.physicalKeys?.[position]) ?? keyPlace(board, position, geometry);
  const sameTap = keyLabel(layout, { layerId, position: a }) === keyLabel(layout, { layerId, position: b });
  const name = (position: number) => place(a) === place(b) ? (position === a ? "first key" : "second key") : place(position);
  return (
    <div className="chat-empty chat-intro">
      <h3 className={compact ? "sr-only" : undefined}>Two keys on {layerName(layout, layerId)}</h3>
      {!compact && <p>Check the change before saving it.</p>}
      <div className="chat-pair-actions">
      {[swap, moveBetween(layout, layerId, a, b, true), moveBetween(layout, layerId, b, a, true)].map((move) => {
        if (!move) return null;
        const Arrow = move.copy ? ArrowRight : ArrowLeftRight;
        const direction = sameTap && move.copy ? `From ${name(move.from)}` : null;
        return <button type="button" key={`${move.copy}-${move.from}-${move.to}`} className="local-pair" onClick={() => onPreview(move)} aria-label={`${move.label} ${direction ?? move.detail}`}>
          <span className="transfer-pair" aria-hidden="true">{cap(move.from)}<Arrow size={16} />{cap(move.to)}</span>
          <span>{move.label}{direction && <small>{direction}</small>}</span><ArrowRight size={15} aria-hidden="true" />
        </button>;
      })}
      </div>
    </div>
  );
}
