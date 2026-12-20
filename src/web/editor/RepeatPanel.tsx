import { ArrowRight, LoaderCircle, X } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import type { ApplyResponse } from "../../api/http.ts";
import type { BoardDefinition } from "../../boards/schema.ts";
import { layerDisplayName } from "../../layout/cap-words.ts";
import { bindingLegend } from "../../layout/legend.ts";
import type { Layer, Layout } from "../../layout/schema.ts";
import { ApiError } from "../api.ts";
import { applyChange } from "../api-write.ts";
import { type PageFailure, pageFailure } from "../shell/unexpected.ts";
import { keyPressTitle } from "../card/card-words.ts";
import { KeySample, MarkedKeys } from "../keyboard/KeySample.tsx";
import { fingerWords } from "../light/reach-words.ts";
import { ApplyProblem, applyStopped } from "./ApplyProblem.tsx";
import { remainingKeys, repeatMeaning, repeatOps, repeatSummary, type RepeatPlan, type RepeatRow } from "./repeat-plan.ts";
import { canDrop, lostFunctionsIn, placeableBinding, splitLost, type Placement } from "./lost-functions.ts";
import { LostFunctions } from "./LostFunctions.tsx";
import { useCheckOps } from "./useCheckOps.ts";
import { Validation } from "./Validation.tsx";
import "./editor.css";

interface Props {
  token: string;
  layoutRef: string;
  layout: Layout;
  revisionId: string;
  /** The layer and keys of the selection the panel repeats onto. */
  layerId: string;
  plan: RepeatPlan;
  fingers: BoardDefinition["fingers"];
  placing: string | null;
  placements: readonly Placement[];
  onPlace: (request: Pick<Placement, "binding" | "function"> | null) => void;
  onUnplace: (fn: string) => void;
  applying: boolean;
  onApplying: (active: boolean) => void;
  onClose: () => void;
  /** Shows the new layout. Never rejects for a failed read: the change is written, so the Viewer says so with Show the new layout (R6-03). */
  onApplied: (result: ApplyResponse, refocus: boolean) => Promise<void>;
  onStale: () => void;
}

// Repeats the editor's last change on the selected keys as one change set (D-011): the same path an
// edit takes, so it is checked before it is saved and undoes as one step.
export function RepeatPanel({ token, layoutRef, layout, revisionId, layerId, plan, fingers, placements, placing, onPlace, onUnplace, applying, onApplying, onClose, onApplied, onStale }: Props) {
  const [drops, setDrops] = useState<ReadonlySet<string>>(new Set());
  const reason = repeatSummary(layout, layerId, plan);
  const ops = useMemo(() => repeatOps(plan, placements, drops, reason), [plan, placements, drops, reason]);
  const { state, recheck } = useCheckOps(token, layoutRef, revisionId, ops);
  // The failure keeps its code (R9-05): Apply is its Try again, and an answer that fails the same way every time turns Apply off, with
  // Restart keyloom and the log beside the sentence.
  const [applyError, setApplyError] = useState<PageFailure | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const decisions = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useLayoutEffect(() => {
    if (placing === null && document.activeElement?.matches("button.cap:focus-visible")) decisions.current?.focus();
  }, [placing]);

  function decideDrops(fns: readonly string[], drop: boolean) {
    const next = new Set(drops);
    for (const fn of fns) {
      if (drop) next.add(fn);
      else next.delete(fn);
    }
    focusDecisions(next.size + placements.length);
    setDrops(next);
  }

  function focusDecisions(count: number) {
    const focus = count > 0 ? decisions.current : heading.current;
    focus?.focus({ preventScroll: true });
  }

  const targets = useMemo(() => ops.flatMap((op) => op.op === "setBinding" ? [op.at] : []), [ops]);
  const changed = useMemo(() => [...new Set(targets.map((slot) => slot.position))], [targets]);

  const result = state.status === "done" ? state.result : null;
  if (result && drops.size > result.diff.dropped.length) {
    setDrops(new Set(result.diff.dropped.map((drop) => drop.function)));
  }
  const { direct, collateral } = splitLost(result ? lostFunctionsIn(result) : [], targets);
  const touched = result?.diff.changed.length ?? targets.length;
  const remaining = result ? remainingKeys(layout, result.diff) : [];
  const warnings = result?.warnings.length ?? 0;
  // The route's own not_found is a layout deleted in another window, so no Apply can land (PR #310 CodeRabbit, as checkFailed does).
  const canApply = plan.ops.length > 0 && placing === null && result !== null && result.ok && !applying && !applyStopped(applyError);
  const idleNote = plan.transform === null ? "There’s no change to repeat." : "None of these keys would change.";

  async function apply(refocus: boolean) {
    if (!canApply) return;
    const summary = repeatSummary(layout, layerId, plan, placements, drops);
    onApplying(true);
    setApplyError(null);
    try {
      const result = await applyChange(token, layoutRef, { baseRevisionId: revisionId, ops, summary });
      await onApplied(result, refocus);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code?.startsWith("stale")) onStale();
      else setApplyError(pageFailure(error, "The change could not be applied."));
    } finally {
      onApplying(false);
    }
  }

  return (
    <section
      className="card editor repeat"
      aria-label="Repeat the last change on the selection"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          if (!applying) onClose();
        }
      }}
    >
      <div className="repeat-preview" inert={applying}>
        <RepeatKeys layout={layout} layerId={layerId} fingers={fingers} plan={plan} onClose={onClose} applying={applying} changed={changed} heading={heading} />
        <LostFunctions
          ref={decisions}
          layout={layout}
          compact
          rows={direct.map((lost) => ({ lost, droppable: result !== null && canDrop(lost, layout, result) }))}
          strandedCount={collateral.length}
          strandedLayers={[...new Set(collateral.flatMap((lost) => lost.was.map((slot) => layout.layers.find((l) => l.id === slot.layerId)?.name ?? "another layer")))]}
          placements={placements}
          drops={drops}
          placing={placing}
          onPlace={(lost) => {
            const binding = placeableBinding(layout, lost);
            if (binding) onPlace({ function: lost.function, binding });
          }}
          onCancelPlace={() => onPlace(null)}
          onUnplace={(fn) => {
            focusDecisions(placements.length - 1 + drops.size);
            onUnplace(fn);
          }}
          onDrop={(fns) => decideDrops(fns, true)}
          onKeep={(fn) => decideDrops([fn], false)}
        />
        <Validation token={token} layout={layout} idleNote={idleNote} state={state} onRecheck={recheck} showMoves={false} hideLost={direct.length + collateral.length > 0} onShowLatest={onStale} />
        {remaining.length > 0 && <p className="muted">{remaining.join(" ")}</p>}

        {applyError !== null && <ApplyProblem token={token} failure={applyError} className="blocked" />}
      </div>
      <footer className="repeat-actions">
        <button type="button" className="button" onClick={onClose} disabled={applying}>Cancel</button>
        <button type="button" className="button button-primary" disabled={!canApply} onClick={(event) => void apply(event.detail === 0)}>
          {applying ? <LoaderCircle size={14} className="spin" aria-hidden="true" /> : null}
          {applyWords(applying, result?.ok ? warnings : 0, touched)}
        </button>
      </footer>
    </section>
  );
}

function applyWords(applying: boolean, warnings: number, touched: number) {
  if (applying) return "Applying";
  if (warnings) return `Apply with ${warnings} ${warnings === 1 ? "warning" : "warnings"}`;
  return touched ? `Apply to ${touched} ${touched === 1 ? "key" : "keys"}` : "Apply change";
}

function RepeatKeys({ layout, layerId, fingers, plan, changed, heading, onClose, applying }: Pick<Props, "layout" | "layerId" | "fingers" | "plan" | "onClose" | "applying"> & {
  changed: number[];
  heading: Ref<HTMLHeadingElement>;
}) {
  const layer = layout.layers.find((l) => l.id === layerId);
  const layerName = layerDisplayName(layer?.name ?? layerId);
  return (
    <>
      <header className="repeat-head">
        <div>
          <h2 ref={heading} tabIndex={-1}>Repeat on {layerName}</h2>
          {plan.transform && <p className="muted">{repeatMeaning(layout, plan.transform)}</p>}
        </div>
        {changed.length > 0 && <MarkedKeys positions={changed} />}
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose} disabled={applying}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      {!layer || plan.rows.length === 0 ? null : (
        <ul className="repeat-rows" aria-label={`What changes on ${layerName}`}>
          {plan.rows.map((row) => (
            <KeyChange key={row.position} layer={layer} layout={layout} row={row} finger={fingerWords(fingers[String(row.position)])} />
          ))}
        </ul>
      )}
    </>
  );
}

function KeyChange({ layout, layer, row, finger }: { layout: Layout; layer: Layer; row: RepeatRow; finger: string | null }) {
  const { position } = row;
  const before = layer.bindings[position];
  const name = before ? keyPressTitle(before, layout) : "Missing key";
  const after = row.kind === "change" ? row.after : null;
  const result = after ? keyPressTitle(after, layout) : null;
  const concise = before?.kind === "key" && after?.kind === "key" && name.length === 1 && result?.length === 1;
  return (
    <li data-kind={row.kind} data-simple={concise && finger ? true : undefined}>
      <span className="repeat-caps" aria-hidden="true">
        {before && <KeySample position={position} layer={layer} unit={40} tone={before.kind} legend={bindingLegend(before, layout)} />}
        {after && <>
          <ArrowRight size={14} />
          <KeySample position={position} layer={layer} unit={40} tone={after.kind} legend={bindingLegend(after, layout)} />
        </>}
      </span>
      <span className="repeat-key">
        {finger && <span className="repeat-finger">{finger}</span>}
        <span className={concise && finger ? "sr-only" : undefined}>{result ? `${name} becomes ${result}` : name}</span>
        {row.kind === "same" && <span className="muted">Already matches</span>}
        {row.kind === "skip" && <span className="muted">Skipped. {row.reason}</span>}
      </span>
    </li>
  );
}
