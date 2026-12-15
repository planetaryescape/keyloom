import { ArrowRight, TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import { keyWords } from "../../layout/describe.ts";
import type { Layout } from "../../layout/schema.ts";
import { ConfirmDialog } from "../configs/ConfigDialogs.tsx";
import { Silhouette } from "../keyboard/Silhouette.tsx";
import { functionName } from "../editor/function-label.ts";
import { dropsToAllow } from "../editor/lost-functions.ts";
import { copyOps } from "../editor/move-ops.ts";
import { type CheckState, useOpsCheck } from "../editor/useCheck.ts";
import { moveCap, movePlace } from "./MoveKeys.tsx";
import { RetryOrRestart } from "../shell/UnexpectedWayOut.tsx";
import { moveAction, type KeyMove } from "./key-move.ts";
import { layerName } from "./proposal-facts.ts";

function confirmWords(copy: boolean, names: readonly string[]) {
  if (!copy) return "Swap keys";
  if (names.length > 1) return `Drop ${names.length} actions`;
  const name = names[0];
  if (!name) return "Copy key";
  return name.length <= 13 ? `Drop ${name}` : "Drop this action";
}

function CopyCheck({ state, token, recheck, names, onPreviewSwap }: {
  state: CheckState;
  token: string;
  recheck: () => void;
  names: readonly string[];
  onPreviewSwap: () => void;
}) {
  if (state.status === "error") return <>
    <p>{state.message}</p>
    <RetryOrRestart token={token} failure={state} onRetry={recheck} />
  </>;
  if (state.status !== "done") return <p>Checking what this copy replaces…</p>;
  const { errors, warnings } = state.result;
  return <>
    {names.length > 0 ? <p className="move-loss">
      <TriangleAlert size={16} aria-hidden="true" />
      <span>This removes the only copy of <strong>{names.join(", ")}</strong>. Undo restores it.{" "}
        <button type="button" className="link-button" onClick={onPreviewSwap}>Preview a swap to keep both</button>
      </span>
    </p> : errors.map((issue, index) => <p key={index}>{issue.plain ?? issue.message}</p>)}
    {warnings.length > 0 && <details>
      <summary>{warnings.length === 1 ? "One warning" : `${warnings.length} warnings`}</summary>
      {warnings.map((issue, index) => <p key={index}>{issue.plain ?? issue.message}</p>)}
    </details>}
  </>;
}

export function KeyMovePreview({ move, board, geometry, layout, token, layoutRef, revisionId, stale, onPreviewSwap, onConfirm, onClose }: {
  move: KeyMove;
  board: BoardDefinition;
  geometry: Geometry | undefined;
  layout: Layout;
  token: string;
  layoutRef: string;
  revisionId: string;
  stale: boolean;
  onPreviewSwap: () => void;
  onConfirm: (drops: readonly string[]) => void;
  onClose: () => void;
}) {
  const { from, to, copy, layerId } = move;
  const index = layout.layers.findIndex((candidate) => candidate.id === layerId);
  const layer = layout.layers[index];
  const ops = copy && !stale ? copyOps(layout, { layerId, position: from }, { layerId, position: to }) : null;
  const { state, recheck, checkNow } = useOpsCheck({ token, layoutRef, revisionId, ops });
  const cancel = useRef<HTMLButtonElement>(null);
  const retry = () => {
    cancel.current?.focus();
    recheck();
  };
  useEffect(() => {
    if (state.status === "checking") void checkNow();
  }, [state.status, checkNow]);
  const blocked = stale || !layer?.bindings[from] || !layer.bindings[to] || (copy && !ops) || (state.status === "error" && state.stale);
  const drops = !copy ? [] : state.status === "done" ? dropsToAllow(state.result) : null;
  const names = drops?.map((fn) => fn.startsWith("key:") && !fn.includes("+") ? keyWords(fn.slice(4)) : functionName(fn, layout)) ?? [];
  const change = (before: number, after: number) => {
    const a = layer?.bindings[before];
    const b = layer?.bindings[after];
    if (!a || !b) return null;
    const place = movePlace(board, geometry, before);
    return (
      <div className="move-preview-row">
        <div className="transfer-pair" aria-hidden="true">{moveCap(layout, index, before, 46)}<ArrowRight size={15} />{moveCap(layout, index, before, 46, b)}</div>
        <div>
          <strong>{place}</strong>
          <p>{moveAction(a, layout)} <span aria-hidden="true">→</span><span className="sr-only"> changes to </span> {moveAction(b, layout)}</p>
        </div>
      </div>
    );
  };
  return (
    <ConfirmDialog
      title={blocked ? "Check the keys again" : `${copy ? "Copy" : "Swap"} on ${layerName(layout, layerId)}?`}
      lines={blocked ? ["The layout changed. Close this preview and check the keys again."] : copy ? [] : ["The keys trade all their actions, including holds."]}
      blocked={blocked || !drops}
      cancelRef={cancel}
      danger={names.length > 0}
      extra={blocked ? null : <div className="move-preview">
        {copy && <div className="move-check" role="status">
          <CopyCheck state={state} token={token} recheck={retry} names={names} onPreviewSwap={onPreviewSwap} />
        </div>}
        {copy && layer?.bindings[from] ? <div className="move-origin">
          <span aria-hidden="true">{moveCap(layout, index, from, 40)}</span>
          <div>
            <strong>{moveAction(layer.bindings[from], layout)}</strong>
            <small>{movePlace(board, geometry, from)} · Unchanged</small>
          </div>
          {geometry && <Silhouette keys={geometry.keys} display={board.display} pointAt={from} width={82} height={40} />}
        </div> : change(from, to)}
        {change(to, from)}
      </div>}
      confirmLabel={confirmWords(copy, names)}
      onConfirm={async () => { if (!blocked && drops) onConfirm(drops); }}
      onClose={onClose}
    />
  );
}
