import { ArrowLeftRight, TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { ChangeOp } from "../../layout/change.ts";
import type { Layout } from "../../layout/schema.ts";
import { moveAction } from "../chat/key-move.ts";
import { MoveChange } from "../chat/MoveKeys.tsx";
import { RetryOrRestart } from "../shell/UnexpectedWayOut.tsx";
import { bindingAt } from "./move-ops.ts";
import { useOpsCheck } from "./useCheck.ts";

interface Props {
  /** What the change is, as it will read in the history. */
  summary: string;
  /** Functions in words that exist nowhere else and would be dropped. */
  names: readonly string[];
  token: string;
  layoutRef: string;
  revisionId: string;
  stale: boolean;
  layout: Layout;
  board: BoardDefinition;
  geometry: Geometry | undefined;
  swap: Extract<ChangeOp, { op: "swapBindings" }> | null;
  onConfirm: (choice: "replace" | "swap") => void;
  onCancel: () => void;
}

// The board's moves (paste, drop, typing) can overwrite the only copy of a function. Like the key
// panel (D-092), keyloom says so in plain words and lets the person choose, never drops silently.
export function DropConfirm({ summary, names, token, layoutRef, revisionId, stale, swap, layout, board, geometry, onConfirm, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { state, checkNow, recheck } = useOpsCheck({ token, layoutRef, revisionId, ops: swap && !stale ? [swap] : null });
  useEffect(() => {
    if (state.status === "checking") void checkNow();
  }, [state.status, checkNow]);
  useEffect(() => {
    const element = dialog.current;
    if (element !== null && !element.open) element.showModal();
  }, []);
  const outdated = stale || (state.status === "error" && state.stale);
  const safe = !outdated && state.status === "done" && state.result.ok;
  const title = outdated ? "The layout changed" : swap ? "Keep both keys?" : "Replace the last copy?";
  const issue = state.status === "done" ? state.result.errors[0] : undefined;
  const source = swap && bindingAt(layout, swap.a);
  const target = swap && bindingAt(layout, swap.b);
  const holds = [source, target].some((b) => b?.kind === "holdTap" || b?.kind === "tapDance");
  return (
    <dialog ref={dialog} className="layer-dialog drop-choice" aria-labelledby="drop-confirm-title" onClose={onCancel} onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <h2 id="drop-confirm-title" className="drop-title">{title}</h2>
      <div className="drop-body">
        {outdated ? <p className="layer-dialog-lead">Check the keys and try again. Nothing was saved.</p> : <>
          <p className="layer-dialog-lead" data-tone="warning">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>{source ? `Copying ${moveAction(source, layout)} here` : "This change"} removes the only copy of <strong>{names.join(", ")}</strong>. Undo brings {names.length === 1 ? "it" : "them"} back.</span>
          </p>
          {swap ? <div className="move-preview" role="status">
            {state.status === "error" ? <>
              <p>{state.message}</p>
              <RetryOrRestart token={token} failure={state} onRetry={recheck} />
            </> : issue ? <p>{issue.plain ?? issue.message}</p> : <>
              {holds && <p>Swapping moves all tap and hold actions together.</p>}
              <MoveChange board={board} geometry={geometry} layout={layout} at={swap.a} source={swap.b} />
              <MoveChange board={board} geometry={geometry} layout={layout} at={swap.b} source={swap.a} />
              {state.status === "done" && state.result.warnings.map((warning, i) => <p key={i}>{warning.plain ?? warning.message}</p>)}
            </>}
          </div> : <p className="muted drop-summary">{summary}</p>}
        </>}
      </div>
      <footer className="layer-dialog-foot">
        <button type="button" className="button" onClick={onCancel}>{outdated ? "Close" : "Cancel"}</button>
        {!outdated && <button type="button" className="button drop-replace" onClick={() => onConfirm("replace")}>Replace anyway</button>}
        {swap && !outdated && <button type="button" className="button button-primary" disabled={!safe} onClick={() => onConfirm("swap")}>
          <ArrowLeftRight size={16} aria-hidden="true" />{state.status === "checking" ? "Checking swap…" : "Swap to keep both"}
        </button>}
      </footer>
    </dialog>
  );
}
