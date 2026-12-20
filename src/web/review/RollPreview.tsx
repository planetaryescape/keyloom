import { ArrowRight, ChevronLeft, LoaderCircle, RotateCcw } from "lucide-react";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { keyName } from "../../boards/key-names.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import { modsWords } from "../../layout/describe.ts";
import type { Layout } from "../../layout/schema.ts";
import { rollTradeoff, type RollRepair } from "../../validation/roll-repair.ts";
import { modifierName } from "../card/card-words.ts";
import { layerName } from "../chat/proposal-facts.ts";
import { moveCap } from "../chat/MoveKeys.tsx";
import { ApplyProblem, applyStopped } from "../editor/ApplyProblem.tsx";
import { Validation } from "../editor/Validation.tsx";
import type { ChangeOutcome } from "../editor/useChange.ts";
import type { CheckState } from "../editor/useCheck.ts";
import { useCheckOps } from "../editor/useCheckOps.ts";
import { demonstrate, type Demonstration } from "../keyboard/demonstration.ts";
import { AfterApplyContext } from "../release/AfterApply.tsx";
import { useMediaQuery } from "../shell/useMediaQuery.ts";
import "./roll-preview.css";

export type RollControls = {
  fixes: RollRepair[];
  preview: RollRepair | null;
  demo: Demonstration | null;
  layoutId: string;
  revisionId: string;
  busy: boolean;
  onShow: (fix: RollRepair | null) => void;
  onSave: (fix: RollRepair) => Promise<ChangeOutcome | null>;
  onLatest: (uncertain?: boolean) => void;
};

export function rollRisk(layout: Layout, example: RollRepair["example"]): string {
  if (example) {
    const binding = layout.layers.find((l) => l.id === example.layerId)?.bindings[example.first];
    if (binding?.kind === "holdTap" && "mods" in binding.hold) {
      const [first, next] = example.letters.toUpperCase();
      const name = modifierName({ kind: "modifier", mods: binding.hold.mods }) ?? modsWords(binding.hold.mods);
      return `If you press ${next} before you release ${first}, ${first} can act as ${name} instead of typing “${example.letters[0]}”.`;
    }
  }
  return "When two letters overlap on the same hand, the first key can act as a modifier. You can keep both letters and still use shortcuts.";
}

export function KeyExample({ layout, layerId, first, second, action, waitMs, words }: Demonstration & {
  layout: Layout; layerId: string; words: string;
}) {
  const group = useRef<HTMLDivElement>(null);
  const [play, replay] = useState(0);
  const layer = layout.layers.findIndex((l) => l.id === layerId);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const unit = useMediaQuery("(max-width: 900px), (max-height: 560px)") ? 54 : 84;
  useLayoutEffect(() => {
    const caps = group.current?.querySelectorAll(".cap");
    if (!reduced && caps) return demonstrate(action, caps[0], caps[1], null, waitMs);
  }, [action, first, second, layerId, waitMs, play, reduced]);
  return (
    <div className="br-roll-hint">
      <figure>
        <h3>{action === "hold" ? "Hold, then tap" : `Example from ${layerName(layout, layerId)}`}</h3>
        <div className="br-roll-pair" ref={group} aria-hidden="true">
          {moveCap(layout, layer, first, unit)}
          {moveCap(layout, layer, second, unit)}
        </div>
        <figcaption>
          {words}
          {!reduced && <button type="button" className="sheet-action" onClick={() => replay((n) => n + 1)}>
            <RotateCcw size={14} aria-hidden="true" />Replay example
          </button>}
        </figcaption>
      </figure>
    </div>
  );
}

function RollDemo({ layout, example, demo, replay }: {
  layout: Layout; example: NonNullable<RollRepair["example"]>; demo: Demonstration; replay: () => void;
}) {
  const group = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLSpanElement>(null);
  const unit = useMediaQuery("(max-width: 360px), (max-width: 640px) and (max-height: 500px)") ? 48 : 66;
  const layer = layout.layers.findIndex((l) => l.id === example.layerId);
  useLayoutEffect(() => {
    const caps = group.current?.querySelectorAll(".cap");
    if (caps) return demonstrate(demo.action, caps[0], caps[1], result.current);
  }, [demo]);
  const [first, second] = example.letters.toUpperCase();
  return (
    <div className="br-roll-demo">
      <div className="br-roll-play" ref={group} role="img" aria-label={`A quick ${first} followed by ${second} types ${example.letters}.`}>
        {moveCap(layout, layer, demo.first, unit)}{moveCap(layout, layer, demo.second, unit)}
        <ArrowRight size={20} aria-hidden="true" />
        <span className="br-roll-output" ref={result}><span>{example.letters[0]}</span><span>{example.letters[1]}</span></span>
      </div>
      <button type="button" className="sheet-close" aria-label="Replay the key presses" title="Replay" onClick={replay}><RotateCcw size={15} aria-hidden="true" /></button>
    </div>
  );
}

type Context = { layout: Layout; board: BoardDefinition; geometry: Geometry | undefined; fix: RollRepair };

function RollKeys({ layout, board, geometry, fix }: Context) {
  const left = new Set(board.hands.left);
  const right = new Set(board.hands.right);
  return layout.layers.map((layer, index) => {
    const slots = fix.slots.filter((slot) => slot.layerId === layer.id);
    if (!slots.length) return null;
    const named = slots.map((slot) => ({
      position: slot.position,
      name: keyName(board, layout, slot, { withLayer: false, ...geometry && { geometry } }),
      side: left.has(slot.position) ? "left" : right.has(slot.position) ? "right" : "middle",
    }));
    const list = <ul>{named.map(({ position, name }) => <li key={position}>{name}</li>)}</ul>;
    return (
      <div className="br-roll-group" key={layer.id}>
        <h3>{layerName(layout, layer.id)} <span>· {slots.length} {slots.length === 1 ? "key" : "keys"}</span></h3>
        {named.length > 20 ? list : <>
          <div className="br-roll-letters">
            {["left", "middle", "right"].map((hand) => {
              const keys = named.filter(({ side }) => side === hand);
              if (!keys.length) return null;
              return <div key={hand}>{keys.map(({ position, name }) => (
                <span key={position} role="img" aria-label={name} title={name}>
                  {moveCap(layout, index, position, 42)}
                </span>
              ))}</div>;
            })}
          </div>
          {fix.scope === "layout" && <details><summary>Key names and positions</summary>{list}</details>}
        </>}
      </div>
    );
  });
}

function SaveRoll({ controls, name, ready, checking, count, onSave }: {
  controls: RollControls; name: string; ready: boolean; checking: boolean; count: number; onSave: () => void;
}) {
  const keyboard = useContext(AfterApplyContext);
  const sync = keyboard?.sync;
  const auto = sync?.layoutId === controls.layoutId && sync.auto.on && !sync.auto.paused && keyboard?.live !== false;
  return (
    <footer className="br-foot">
      <span title={name}>{name}{auto && <strong>{sync.remapper ? "Auto-apply on" : "Auto-sync on"}</strong>}</span>
      <button type="button" className="bar-apply" disabled={!ready || controls.busy} aria-busy={checking || controls.busy} onClick={onSave}>
        {controls.busy ? <><LoaderCircle className="spin" size={15} aria-hidden="true" />Saving</> : `Save for ${count} ${count === 1 ? "key" : "keys"}`}
        {checking && !controls.busy && <LoaderCircle className="spin" size={15} aria-label="Checking" />}
      </button>
    </footer>
  );
}

type Failure = Extract<ChangeOutcome, { ok: false }>;

function rollReadiness(state: CheckState, failure: Failure | null) {
  const problem = failure?.failure;
  const uncertain = problem?.code === "unreachable" || problem?.code === "unreadable";
  const ready = state.status === "done" && state.result.ok && !uncertain && !applyStopped(problem ?? null);
  const blocked = state.status === "error" || (state.status === "done" && !state.result.ok);
  const details = blocked || (state.status === "done" && (state.result.warnings.length > 0 || state.result.diff.reminders.length > 0));
  return { ready, blocked, uncertain, details };
}

export function RollPreview({ token, name, controls, ...context }: Context & { token: string; name: string; controls: RollControls }) {
  const { layout, fix } = context;
  const { state, recheck } = useCheckOps(token, controls.layoutId, controls.revisionId, fix.ops);
  const [failure, setFailure] = useState<Failure | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (document.activeElement === document.body) back.current?.focus({ preventScroll: true });
  }, []);
  const { ready, blocked, uncertain, details } = rollReadiness(state, failure);
  useLayoutEffect(() => {
    if (failure || blocked) problem.current?.scrollIntoView({ block: "nearest" });
  }, [failure, blocked]);
  const save = async () => {
    if (controls.busy || !ready) return;
    setFailure(null);
    const outcome = await controls.onSave(fix);
    if (outcome && !outcome.ok && !outcome.stale) setFailure(outcome);
  };
  return (
    <section className="br-panel br-roll" aria-label="Preview fix">
      <header className="br-head">
        <div>
          <button type="button" ref={back} className="sheet-action" disabled={controls.busy} onClick={() => controls.onShow(null)}><ChevronLeft size={15} aria-hidden="true" />Board review</button>
          <h2>Keep quick rolls as letters</h2>
        </div>
      </header>
      <div className="br-body">
        {fix.example && controls.demo && <RollDemo layout={layout} example={fix.example} demo={controls.demo} replay={() => controls.onShow(fix)} />}
        <p>Tap two letters quickly with one hand to type both. Shortcuts with the other hand still work.</p>
        <p>{rollTradeoff(fix).replace(" ms ", "\u00a0ms ")}</p>
        <RollKeys {...context} />
        <div ref={problem}>
          {details && <Validation token={token} layout={layout} state={state} idleNote="" onRecheck={recheck} showMoves={false} onShowLatest={() => controls.onLatest()} />}
          {state.status === "error" && state.stale && <button type="button" className="sheet-action" onClick={() => controls.onLatest()}>Show the latest layout</button>}
          {failure?.failure ? <ApplyProblem token={token} failure={failure.failure} className="br-apply-failure" /> : failure && <div className="br-apply-failure" role="alert">
            <p>{failure.message} {failure.problems.join(" ")}</p>
          </div>}
          {uncertain && <button type="button" className="sheet-action" onClick={() => controls.onLatest(true)}>Check saved layout</button>}
        </div>
      </div>
      <SaveRoll controls={controls} name={name} ready={ready} checking={state.status === "checking"} count={fix.slots.length} onSave={() => void save()} />
    </section>
  );
}
