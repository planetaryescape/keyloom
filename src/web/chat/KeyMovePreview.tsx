import { TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import { keyWords } from "../../layout/describe.ts";
import type { Layout } from "../../layout/schema.ts";
import { ConfirmDialog } from "../configs/ConfigDialogs.tsx";
import { Silhouette } from "../keyboard/Silhouette.tsx";
import { functionName } from "../editor/function-label.ts";
import { ChoiceGroup } from "../editor/ChoiceGroup.tsx";
import { dropsToAllow } from "../editor/lost-functions.ts";
import { copyOps, tapSwap } from "../editor/move-ops.ts";
import { type CheckState, useOpsCheck } from "../editor/useCheck.ts";
import { MoveChange, moveCap, movePlace } from "./MoveKeys.tsx";
import { RetryOrRestart } from "../shell/UnexpectedWayOut.tsx";
import { moveAction, moveTitle, type KeyMove } from "./key-move.ts";
import { layerName } from "./proposal-facts.ts";

function confirmWords(copy: boolean, names: readonly string[]) {
  if (!copy) return "Swap keys";
  if (names.length > 1) return `Drop ${names.length} actions`;
  const name = names[0];
  if (!name) return "Copy key";
  return name.length <= 13 ? `Drop ${name}` : "Drop this action";
}

function MoveCheck({ state, token, recheck, names, onPreviewSwap, tapsOnly }: {
  state: CheckState;
  token: string;
  recheck: () => void;
  names: readonly string[];
  onPreviewSwap: () => void;
  tapsOnly: boolean;
}) {
  if (state.status === "error") return <>
    <p>{state.message}</p>
    <RetryOrRestart token={token} failure={state} onRetry={recheck} />
  </>;
  if (state.status !== "done") return <p>{tapsOnly ? "Checking both taps…" : "Checking what this copy replaces…"}</p>;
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
  onPreviewSwap: (tapsOnly: boolean) => void;
  onConfirm: (drops: readonly string[]) => void;
  onClose: () => void;
}) {
  const { from, to, mode, layerId } = move;
  const copy = mode === "copy";
  const tapsOnly = mode === "swapTaps";
  const index = layout.layers.findIndex((candidate) => candidate.id === layerId);
  const layer = layout.layers[index];
  const a = { layerId, position: from };
  const b = { layerId, position: to };
  const exchange = !copy && !stale ? tapSwap(layout, a, b) : null;
  const chooseHolds = exchange && (layer?.bindings[from]?.kind === "holdTap" || layer?.bindings[to]?.kind === "holdTap");
  const ops = tapsOnly ? exchange?.ops ?? null : copy && !stale ? copyOps(layout, a, b) : null;
  const { state, recheck, checkNow } = useOpsCheck({ token, layoutRef, revisionId, ops });
  const cancel = useRef<HTMLButtonElement>(null);
  const retry = () => {
    cancel.current?.focus();
    recheck();
  };
  useEffect(() => {
    if (state.status === "checking") void checkNow();
  }, [state.status, checkNow]);
  const blocked = stale || !layer?.bindings[from] || !layer.bindings[to] || ((copy || tapsOnly) && !ops) || (state.status === "error" && state.stale);
  const drops = tapsOnly ? (state.status === "done" && state.result.ok ? [] : null)
    : !copy ? [] : state.status === "done" ? dropsToAllow(state.result) : null;
  const names = drops?.map((fn) => fn.startsWith("key:") && !fn.includes("+") ? keyWords(fn.slice(4)) : functionName(fn, layout)) ?? [];
  const change = (before: number, after: number) => (
    <MoveChange board={board} geometry={geometry} layout={layout} at={{ layerId, position: before }} source={{ layerId, position: after }}
      replacement={tapsOnly ? (before === from ? exchange?.first : exchange?.second) : undefined} />
  );
  const scope = tapsOnly ? "Holds and timing stay in place."
    : chooseHolds ? "Holds and timing move with the taps." : "The keys trade all their actions.";
  return (
    <ConfirmDialog
      title={blocked ? "Check the keys again" : `${moveTitle[mode]} on ${layerName(layout, layerId)}?`}
      lines={blocked ? ["The layout changed. Close this preview and check the keys again."] : copy || chooseHolds ? [] : [scope]}
      blocked={blocked || !drops}
      cancelRef={cancel}
      danger={names.length > 0}
      extra={blocked ? null : <div className="move-preview">
        {chooseHolds && !copy && <div className="move-scope">
          <ChoiceGroup
            legend="What to swap" legendHidden variant="pills"
            choices={[{ value: "swapTaps", label: "Taps only" }, { value: "swapBindings", label: "Whole keys" }]}
            value={mode} onChange={(value) => onPreviewSwap(value === "swapTaps")}
          />
          <p role="status">{scope}</p>
        </div>}
        {(copy || tapsOnly) && <div className="move-check" role="status">
          <MoveCheck state={state} token={token} recheck={retry} names={names} onPreviewSwap={() => onPreviewSwap(false)} tapsOnly={tapsOnly} />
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
      confirmLabel={tapsOnly ? "Swap taps" : confirmWords(copy, names)}
      onConfirm={async () => { if (!blocked && drops) onConfirm(drops); }}
      onClose={onClose}
    />
  );
}
