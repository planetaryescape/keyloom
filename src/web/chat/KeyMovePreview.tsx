import { TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import { keyWords } from "../../layout/describe.ts";
import type { Slot } from "../../layout/change.ts";
import { holdCopyLimit, simpleTap } from "../../layout/rewrap.ts";
import type { Layout } from "../../layout/schema.ts";
import { physicalKeyName } from "../card/card-words.ts";
import { ConfirmDialog } from "../configs/ConfigDialogs.tsx";
import { Silhouette } from "../keyboard/Silhouette.tsx";
import { functionName } from "../editor/function-label.ts";
import { ChoiceGroup } from "../editor/ChoiceGroup.tsx";
import { dropsToAllow } from "../editor/lost-functions.ts";
import { bindingAt, copyOps, holdCopy, planHolds, tapSwap } from "../editor/move-ops.ts";
import { type CheckState, useOpsCheck } from "../editor/useCheck.ts";
import { MoveChange, moveCap, movePlace } from "./MoveKeys.tsx";
import { RetryOrRestart } from "../shell/UnexpectedWayOut.tsx";
import { heldAction, holdTiming, moveAction, moveTitle, type KeyMove } from "./key-move.ts";
import { keyLabel, layerName } from "./proposal-facts.ts";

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
  onPreviewSwap?: () => void;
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
        {onPreviewSwap && <button type="button" className="link-button" onClick={onPreviewSwap}>Preview a swap to keep both</button>}
      </span>
    </p> : errors.map((issue, index) => <p key={index}>{issue.plain ?? issue.message}</p>)}
    {warnings.length > 0 && <details>
      <summary>{warnings.length === 1 ? "One warning" : `${warnings.length} warnings`}</summary>
      {warnings.map((issue, index) => <p key={index}>{issue.plain ?? issue.message}</p>)}
    </details>}
  </>;
}

type PreviewProps = {
  board: BoardDefinition;
  geometry: Geometry | undefined;
  layout: Layout;
  token: string;
  layoutRef: string;
  revisionId: string;
  stale: boolean;
  onConfirm: (drops: readonly string[]) => void;
  onClose: () => void;
};

function dropNames(layout: Layout, drops: readonly string[] | null) {
  return drops?.map((fn) => fn.startsWith("key:") && !fn.includes("+") ? keyWords(fn.slice(4)) : functionName(fn, layout)) ?? [];
}

type HoldPlan = NonNullable<ReturnType<typeof planHolds>>;

function holdTitle(plan: HoldPlan, layout: Layout) {
  const action = heldAction(plan.source, layout);
  const tap = plan.changes.length === 1 ? simpleTap(plan.changes[0]?.after) : null;
  return tap ? `Hold ${physicalKeyName(tap)} for ${action}?` : `Copy the ${action} hold?`;
}

function holdPrompt(count: number, source: string, blocked: boolean, names: readonly string[]) {
  const reason = blocked ? "The layout changed. Close this preview and check the keys again."
    : count === 0 ? "No keys would change." : `Keep ${count === 1 ? "the tap" : "each tap"}. Share the timing with ${source}.`;
  const confirmLabel = names.length ? confirmWords(true, names) : count > 1 ? `Copy to ${count} keys` : "Copy hold";
  return { reason, confirmLabel };
}

function HoldDestinations({ from, plan, board, geometry, layout }: Pick<PreviewProps, "board" | "geometry" | "layout"> & {
  from: Slot;
  plan: HoldPlan;
}) {
  return <>
    {plan.changes.map(({ op, after }) => <MoveChange key={`${op.to.layerId}:${op.to.position}`} board={board} geometry={geometry}
      layout={layout} at={op.to} source={from} replacement={after} holdOnly />)}
    {plan.same > 0 && <p className="muted">{plan.same === 1 ? "One key already has" : `${plan.same} keys already have`} this hold and timing.</p>}
    {plan.skipped.map((slot) => <p className="muted" key={`${slot.layerId}:${slot.position}`}>
      Skipped {movePlace(board, geometry, slot.position)}. {holdCopyLimit(bindingAt(layout, slot)) ?? "This key has no tap to keep."}
    </p>)}
  </>;
}

export function HoldCopyPreview({ from, targets, board, geometry, layout, token, layoutRef, revisionId, stale, onConfirm, onClose }: PreviewProps & {
  from: Slot;
  targets: readonly Slot[];
}) {
  const plan = stale ? null : planHolds(layout, from, targets);
  const ops = plan?.ops.length ? plan.ops : null;
  const { state, recheck } = useOpsCheck({ token, layoutRef, revisionId, ops, immediate: true });
  const cancel = useRef<HTMLButtonElement>(null);
  const blocked = !plan || (state.status === "error" && state.stale);
  const drops = state.status === "done" ? dropsToAllow(state.result) : null;
  const names = dropNames(layout, drops);
  const index = layout.layers.findIndex((l) => l.id === from.layerId);
  const count = plan?.changes.length ?? 0;
  const source = keyLabel(layout, from);
  const { reason, confirmLabel } = holdPrompt(count, source, blocked, names);
  return (
    <ConfirmDialog
      title={blocked ? "Check the keys again" : holdTitle(plan, layout)}
      lines={[reason]}
      blocked={blocked || !ops || !drops}
      cancelRef={cancel}
      danger={names.length > 0}
      extra={blocked ? null : <div className="move-preview move-hold">
        <div className="move-origin">
          <span aria-hidden="true">{moveCap(layout, index, from.position, 46)}</span>
          <div>
            <strong>From {source} on {layerName(layout, from.layerId)}</strong>
            <small>{movePlace(board, geometry, from.position)} · <span className="move-term">{holdTiming(plan.source, layout, board, "time")}</span></small>
          </div>
          {geometry && <Silhouette keys={geometry.keys} display={board.display} pointAt={from.position} width={82} height={40} />}
        </div>
        {ops && <div className="move-check" role="status">
          <MoveCheck state={state} token={token} recheck={() => { cancel.current?.focus(); recheck(); }} names={names} tapsOnly={false} />
        </div>}
        <HoldDestinations plan={plan} board={board} geometry={geometry} layout={layout} from={from} />
      </div>}
      confirmLabel={confirmLabel}
      onConfirm={async () => { if (!blocked && ops && drops) onConfirm(drops); }}
      onClose={onClose}
    />
  );
}

type KeyMoveProps = PreviewProps & {
  move: KeyMove;
  onPreviewSwap: (tapsOnly: boolean) => void;
  onPreviewHold?: () => void;
};

export function KeyMovePreview(props: KeyMoveProps) {
  const { move: { mode, layerId, from, to } } = props;
  if (mode === "copyHold") return <HoldCopyPreview {...props} from={{ layerId, position: from }} targets={[{ layerId, position: to }]} />;
  return <MovePreview {...props} />;
}

function MovePreview({ move, board, geometry, layout, token, layoutRef, revisionId, stale, onPreviewHold, onPreviewSwap, onConfirm, onClose }: KeyMoveProps) {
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
  const names = dropNames(layout, drops);
  const hold = copy && !blocked && onPreviewHold ? holdCopy(layout, a, b) : null;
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
        {hold && <button type="button" className="button move-hold-choice" onClick={onPreviewHold}>Copy just the {heldAction(hold.source, layout)} hold…</button>}
      </div>}
      confirmLabel={tapsOnly ? "Swap taps" : confirmWords(copy, names)}
      onConfirm={async () => { if (!blocked && drops) onConfirm(drops); }}
      onClose={onClose}
    />
  );
}
