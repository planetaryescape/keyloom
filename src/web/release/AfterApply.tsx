import { Check, CircleAlert, Hammer, Keyboard, Play, Redo2, RefreshCw, Replace, Settings2, Undo2, Upload } from "lucide-react";
import { createContext, useContext, type Ref } from "react";
import type { BoardSync } from "../../api/http.ts";
import { MarkedKeys } from "../keyboard/KeySample.tsx";
import { keyDelivery } from "../sync/key-delivery.ts";
import "../sync/key-delivery.css";
import { type AfterApply, afterApply } from "./flash-words.ts";

/**
 * What the layout page knows about its keyboard, for the line a proposal card shows after Apply (R2-01). The page provides it, so the
 * chat between them doesn't carry the keyboard's state through every level.
 */
export type AfterApplyKeyboard = {
  board: { firmware: string; name: string };
  layoutId: string;
  /** The revision the page shows now, so the line can tell a sync view that already has this change from one that doesn't yet. */
  revisionId: string;
  sync: BoardSync | undefined;
  live?: boolean;
  requesting?: boolean;
  onApplyNow: () => void;
  onPutOn: () => void;
  /** Opens the keyboard's status popover, with kanata's setup checklist (R3-03). */
  onOpenStatus: () => void;
  /** Opens the confirm that replaces a kanata config keyloom didn't write (R3-03). */
  onReplaceForeign: () => void;
};

export const AfterApplyContext = createContext<AfterApplyKeyboard | null>(null);

const ICONS = { apply_now: Play, put_on: Upload, open_release: Hammer, open_status: Settings2, replace_foreign: Replace } as const;

/** What the line's button does, for the card and the Applied toast alike. Without a page around it only Build and flash can run. */
export function afterApplyRun(action: AfterApply["action"], keyboard: AfterApplyKeyboard | null, onOpenRelease: () => void): (() => void) | null {
  switch (action?.id) {
    case undefined: return null;
    case "apply_now": return keyboard?.onApplyNow ?? null;
    case "put_on": return keyboard?.onPutOn ?? null;
    case "open_status": return keyboard?.onOpenStatus ?? null;
    case "replace_foreign": return keyboard?.onReplaceForeign ?? null;
    case "open_release": return onOpenRelease;
  }
}

/** The sentence and its one button. Without a page around it, a board that is built offers Build and flash, as before. */
export function AfterApplyNote({ board, onOpenRelease, compact = false, positions, history, ref }: {
  ref?: Ref<HTMLDivElement>;
  compact?: boolean;
  positions?: readonly number[];
  board: { firmware: string; name: string };
  onOpenRelease: () => void;
  history?: { direction: "undo" | "redo"; completed?: "undo" | "redo" | undefined; busy: boolean; run: () => void } | null;
}) {
  const keyboard = useContext(AfterApplyContext);
  const current = keyboard?.board ?? board;
  const line = afterApply(current, keyboard?.sync, keyboard?.layoutId ?? "", keyboard?.revisionId);
  const delivery = compact || keyboard?.live === false ? keyDelivery(current, keyboard?.sync, keyboard?.layoutId ?? "", keyboard?.revisionId ?? "", keyboard?.live) : null;
  const action = delivery === null ? line.action : delivery.action;
  const run = afterApplyRun(action, keyboard, onOpenRelease);
  const requesting = action?.id === "apply_now" && keyboard?.requesting === true;
  const Icon = action === null ? null : action.verify ? RefreshCw : ICONS[action.id];
  const HistoryIcon = history?.direction === "redo" ? Redo2 : Undo2;
  const completed = history?.completed === "undo" ? "Undone here" : history?.completed === "redo" ? "Redone here" : null;
  return (
    <>
      {delivery === null ? <p><strong>{line.lead}</strong> {line.text}</p> : (
        <div className="key-delivery" ref={ref} data-phase={delivery.phase}>
          {positions?.length ? (
            <span className="delivery-board" role="img" aria-label={positions.length === 1 ? "1 key marked" : `${positions.length} keys marked`}>
              <MarkedKeys positions={positions} />
            </span>
          ) : (
            <span className="delivery-icon" aria-hidden="true">
              {delivery.phase === "confirmed" ? <Check size={17} /> : delivery.phase === "attention" ? <CircleAlert size={17} /> : <Keyboard size={18} />}
            </span>
          )}
          <p>
            <strong>{delivery.phase === "confirmed" ? delivery.title : completed ?? delivery.title}</strong>
            {history ? (
              <button type="button" className="delivery-undo" disabled={history.busy} onClick={history.run}>
                <HistoryIcon size={13} aria-hidden="true" />{history.direction === "redo" ? "Redo" : "Undo"}
              </button>
            ) : null}
            <span>{delivery.detail}</span>
          </p>
        </div>
      )}
      {action === null || run === null || Icon === null ? null : (
        <button type="button" className="button" disabled={requesting} onClick={() => run()}>
          <Icon size={14} aria-hidden="true" />
          {requesting ? "Requesting…" : action.label}
        </button>
      )}
    </>
  );
}
