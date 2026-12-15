import { TriangleAlert } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import type { Combo, Layout } from "../../layout/schema.ts";
import { comboAction } from "./combo-ops.ts";

interface Props {
  layout: Layout;
  before: Combo;
  after: Combo | null;
  discard: boolean;
  losses: string[];
  checking: boolean;
  applying: boolean;
  canApply: boolean;
  children: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ComboReview({ layout, before, after, discard, losses, checking, applying, canApply, children, onCancel, onConfirm }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const modal = ref.current;
    if (modal && !modal.open) modal.showModal();
    return () => modal?.close();
  }, []);
  const deleting = after === null;
  return (
    <dialog ref={ref} className="layer-dialog drop-choice" aria-labelledby={id}
      onCancel={(event) => { event.preventDefault(); if (!applying) onCancel(); }}>
      <h2 id={id} className="drop-title">{deleting ? "Delete this combo?" : "Replace the last copy?"}</h2>
      <div className="drop-body">
        <p className="layer-dialog-lead">{deleting ? "Remove" : "Before"} <strong>{comboAction(layout, before)}</strong></p>
        {after && <p className="layer-dialog-lead">After <strong>{comboAction(layout, after)}</strong></p>}
        {discard && <p className="muted drop-summary">Deleting it also discards your edits to this combo.</p>}
        <div role="status">
          {checking ? <p>Checking the layout…</p> : losses.length > 0 && <p className="layer-dialog-lead drop-summary" data-tone="warning">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>This removes the last copy of <strong>{losses.join(", ")}</strong>. Undo brings {losses.length === 1 ? "it" : "them"} back.</span>
          </p>}
        </div>
        {children}
      </div>
      <footer className="layer-dialog-foot">
        <button type="button" className="button" disabled={applying} onClick={onCancel}>Cancel</button>
        <button type="button" className="button drop-replace" disabled={!canApply} onClick={onConfirm}>
          {applying ? "Saving…" : deleting ? "Delete combo" : "Replace anyway"}
        </button>
      </footer>
    </dialog>
  );
}
