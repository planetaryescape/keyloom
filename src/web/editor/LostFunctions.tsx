import { ArrowRight, CircleAlert, CircleCheck, MousePointerClick, X } from "lucide-react";
import { useLayoutEffect, useRef, type Ref } from "react";
import type { Layout } from "../../layout/schema.ts";
import { functionName } from "./function-label.ts";
import { type LostFunction, type Placement, type PlaceRequest, keyName, layerReachedBy, placeableBinding } from "./lost-functions.ts";

export interface LostRow {
  lost: LostFunction;
  /** False when dropping it would strand a layer, so the only way forward is to keep it. */
  droppable: boolean;
}

interface Props {
  layout: Layout;
  ref?: Ref<HTMLDivElement>;
  compact?: boolean;
  replacement?: string | undefined;
  /** Functions the draft would lose from the keys it touches and nobody has dealt with yet. */
  rows: readonly LostRow[];
  /** Functions that were only on a layer the draft cuts off. They return once its key is kept. */
  strandedCount: number;
  strandedLayers: readonly string[];
  drops: ReadonlySet<string>;
  placements: readonly Placement[];
  /** The function waiting for a key to be clicked on the board. */
  placing: PlaceRequest | null;
  onDrop: (fns: readonly string[]) => void;
  onKeep: (fn: string) => void;
  onPlace: (lost: LostFunction) => void;
  onCancelPlace: () => void;
  onUnplace: (fn: string) => void;
}

// A change that would lose a function asks what to do with it in plain words (D-092) rather than
// showing the validator's text: drop it, or keep it by putting it on another key first.
export function LostFunctions({
  ref, layout, compact, replacement, rows, strandedCount, strandedLayers, drops, placements, placing, onDrop, onKeep, onPlace, onCancelPlace, onUnplace,
}: Props) {
  const prompt = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    prompt.current?.scrollIntoView?.({ block: "nearest" });
  }, [placing]);
  const droppable = rows.filter((row) => row.droppable && row.lost.function !== placing?.function);
  const nothing = rows.length === 0 && drops.size === 0 && placements.length === 0 && strandedCount === 0 && placing === null;
  if (nothing) return null;
  return (
    <div ref={ref} className="lost" role="group" tabIndex={-1} aria-label="Keys that would be lost" aria-live="polite">
      <ul className="lost-list">
        {rows.map(({ lost, droppable: canDrop }) => {
          const name = functionName(lost.function, layout);
          const waiting = placing?.function === lost.function;
          const layerName = canDrop ? null : layerReachedBy(layout, lost);
          return (
            <li key={lost.function} ref={waiting ? prompt : null} className="lost-row" data-waiting={waiting}>
              {waiting ? <MousePointerClick size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}
              <div className="lost-body">
                <p>
                  {waiting
                    ? placing.problem ? `${placing.problem} Pick another key for ${name}.` : `Pick a key for ${name}.`
                    : layerName === null
                      ? compact ? `You’d lose ${name}` : replacement ? `Replacing this key with ${replacement} removes ${name}.` : `${name} won't be on your keyboard any more.`
                      : `${name} is the only way to reach ${layerName}, so everything on it would be out of reach.`}
                </p>
                <div className="lost-actions">
                  {waiting ? (
                    <button type="button" className="button" onClick={onCancelPlace} aria-keyshortcuts="Escape">Cancel move</button>
                  ) : (
                    <>
                      {placeableBinding(layout, lost) === null ? null : (
                        <button type="button" className="button" disabled={placing !== null} onClick={() => onPlace(lost)}>Move {name} first</button>
                      )}
                      {canDrop ? <button type="button" className="button" disabled={placing !== null} onClick={() => onDrop([lost.function])}>Drop {name}</button> : null}
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
        {strandedCount === 0 ? null : (
          <li className="lost-row lost-note">
            <CircleAlert size={16} aria-hidden="true" />
            <p>
              {strandedCount === 1 ? "1 other key" : `${strandedCount} other keys`} on {strandedLayers.join(" and ")} would be out of reach. They come back once a key switches to {strandedLayers.length === 1 ? "that layer" : "those layers"} again.
            </p>
          </li>
        )}
        {placements.map((placement) => (
          <li key={`p:${placement.function}`} className="lost-row lost-done">
            <ArrowRight size={16} aria-hidden="true" />
            <div className="lost-body">
              <p>{functionName(placement.function, layout)} goes on {keyName(layout, placement.slot)}.</p>
              <div className="lost-actions">
                <button type="button" className="button" disabled={placing !== null} onClick={() => onUnplace(placement.function)}>Don&apos;t move it</button>
              </div>
            </div>
          </li>
        ))}
        {[...drops].map((fn) => (
          <li key={`d:${fn}`} className="lost-row lost-done">
            <CircleCheck size={16} aria-hidden="true" />
            <div className="lost-body">
              <p>{functionName(fn, layout)} will be dropped.</p>
              <div className="lost-actions">
                <button type="button" className="button" disabled={placing !== null} onClick={() => onKeep(fn)}>Keep it</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {placing !== null || droppable.length < 2 ? null : (
        <button type="button" className="button lost-all" onClick={() => onDrop(droppable.map((row) => row.lost.function))}>
          <X size={14} aria-hidden="true" />
          {compact && droppable.length === 2 ? "Drop both" : `Drop all ${droppable.length}`}
        </button>
      )}
    </div>
  );
}
