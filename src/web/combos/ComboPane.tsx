import { ArrowRight, LoaderCircle, MousePointerClick, Plus, Trash2, X } from "lucide-react";
import { SheetHead } from "../shell/Sheet.tsx";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ApplyResponse } from "../../api/http.ts";
import { describeKey } from "../../layout/describe.ts";
import type { ChangeOp } from "../../layout/change.ts";
import { deepEqual } from "../../layout/equal.ts";
import type { Binding, Combo, Layout } from "../../layout/schema.ts";
import { ApiError } from "../api.ts";
import { applyChange } from "../api-write.ts";
import { bindingFromDraft, bindingSummary, draftFromBinding, type Draft } from "../editor/draft.ts";
import { CardMods } from "../card/CardMods.tsx";
import { functionName } from "../editor/function-label.ts";
import { dropsToAllow } from "../editor/lost-functions.ts";
import { useOpsCheck } from "../editor/useCheck.ts";
import { ApplyProblem, applyProblem, applyStopped } from "../editor/ApplyProblem.tsx";
import { Validation } from "../editor/Validation.tsx";
import type { PageFailure } from "../shell/unexpected.ts";
import type { PickerTab } from "../panel/picker-items.ts";
import { SlotPicker } from "../panel/SlotPicker.tsx";
import { canToggleTapMods, pickTap, tapMods, toggleTapMod, type TapPick } from "../panel/slots.ts";
import { comboAction, comboKeys, comboLayer, newComboId, comboNameFor, comboProblem, comboSummary, layersFromChoice, MIN_COMBO_KEYS, removeComboOps, upsertComboOps } from "./combo-ops.ts";
import { draftFromCombo, keepComboDraft, refreshComboDraft, type ComboDraft, type ComboField } from "./combo-draft.ts";
import { ComboReview } from "./ComboReview.tsx";
import "./combos.css";
import "../card/card.css";
import { bindingLegend } from "../../layout/legend.ts";
import { layerDisplayName } from "../../layout/cap-words.ts";
import { KeySample } from "../keyboard/KeySample.tsx";
import { HeroCap } from "../card/HeroCap.tsx";
import { cardTitle } from "../card/card-words.ts";

export { draftFromCombo, keepComboDraft, type ComboDraft };

/**
 * What Open combo from another place (the delete-layer dialog) does while a combo card may hold edits (#290 review). An unchanged card
 * is replaced (`open`). A changed one is never replaced: the same combo shows the card as it is (`show_draft`), and another one waits
 * until the card is applied or closed (`blocked`).
 */
export function openComboFromElsewhere(draft: ComboDraft | null, combos: readonly Combo[], id: string): "open" | "show_draft" | "blocked" {
  const pending = keepComboDraft(draft, combos);
  if (!pending) return "open";
  return pending.id === id ? "show_draft" : "blocked";
}

/** Why Open combo waits while another combo's card holds edits (R5-13), said in the dialog the person is in. */
export function comboDraftWaits(draft: ComboDraft): string {
  return draft.isNew
    ? "The combo you're making isn't applied yet. Apply or close it before you open another combo."
    : `Your changes to the combo ${draft.name.trim() === "" ? "you're editing" : `“${draft.name.trim()}”`} aren't applied yet. Apply or close them before you open another combo.`;
}

interface ListProps {
  layout: Layout;
  layerId?: string;
  recent?: { combo: Combo; note: ReactNode } | undefined;
  onOpen: (combo: Combo) => void;
  onHover: (id: string | null) => void;
  onClose: () => void;
  /** Starts a new combo with no keys yet, picking them on the board (R3-23). Absent where the page can't. */
  onNew?: (() => void) | undefined;
}

const layersText = (layout: Layout, layerIds: Combo["layerIds"]) =>
  layerIds === "all" ? "All layers" : layerIds.map((id) => layerDisplayName(layout.layers.find((layer) => layer.id === id)?.name ?? id)).join(", ");

function ComboRow({ combo, layout, layerId, onOpen, onHover }: Pick<ListProps, "layout" | "layerId" | "onOpen" | "onHover"> & { combo: Combo }) {
  const index = comboLayer(layout, combo, layerId);
  const faces = combo.positions.map((pos) => describeKey(layout, index, pos));
  const keys = faces.map((face) => face?.legend.tap || "blank key").join(" and ");
  const sends = cardTitle(combo.output, layout);
  const scope = layersText(layout, combo.layerIds);
  return (
    <button type="button" className="sheet-row" aria-label={`${keys} together send ${sends} · ${scope}`}
      onClick={() => onOpen(combo)}
      onPointerEnter={() => onHover(combo.id)} onPointerLeave={() => onHover(null)}
      onFocus={() => onHover(combo.id)} onBlur={() => onHover(null)}>
      <span className="combo-label">
        {faces.map((face, i) => face && (
          <span key={combo.positions[i]} className="combo-label-key">
            {i > 0 && <Plus size={11} aria-hidden="true" />}
            <KeySample position={combo.positions[i]} layer={layout.layers[index]} unit={36} tone={face.kind} legend={face.legend} />
          </span>
        ))}
        <span className="combo-result"><ArrowRight size={14} aria-hidden="true" />{sends}</span>
      </span>
      <span className="sheet-row-meta">{scope}</span>
    </button>
  );
}

export function ComboList({ layout, recent, onNew, onClose, ...actions }: ListProps) {
  const saved = layout.combos.find((item) => item.id === recent?.combo.id);
  const items = saved ? [saved, ...layout.combos.filter((item) => item !== saved)] : layout.combos;
  const create = onNew && (
    <button type="button" className="sheet-action" onClick={onNew}>
      <Plus size={14} aria-hidden="true" />
      New combo
    </button>
  );
  const delivery = recent?.note && (
    <div className="card-foot card-saved combo-delivery" role="status" aria-atomic="true">
      <span className={saved ? "sr-only" : "combo-removed"}>{!saved && "Removed "}{comboAction(layout, saved ?? recent.combo)}</span>
      {recent.note}
    </div>
  );
  return (
    <section className="combo-pane" aria-label="Combos">
      <SheetHead title="Combos" lead={!items.length && !delivery ? "Press two or more keys together for a shortcut." : undefined}
        closeLabel="Close the combos list" onClose={onClose}>
        {items.length ? create : null}
      </SheetHead>
      <div className="sheet-body">
        {!saved && delivery}
        {items.length ? (
          <ul className="sheet-rows">
            {items.map((combo) => (
              <li key={combo.id}>
                <ComboRow layout={layout} combo={combo} {...actions} />
                {saved === combo && delivery}
              </li>
            ))}
          </ul>
        ) : (
          <div className="sheet-empty">
            {!delivery && <p>{onNew ? "Create a combo, then click its keys on the board." : "Shift-click two or more keys on the board, then choose Make a combo."}</p>}
            {create}
          </div>
        )}
      </div>
    </section>
  );
}

interface EditorProps {
  token: string;
  layoutRef: string;
  revisionId: string;
  layout: Layout;
  /** The layer on the board, which the picker excludes nothing for but needs to number layer choices. */
  layerId: string;
  draft: ComboDraft;
  onDraft: (draft: ComboDraft) => void;
  /** While picking, clicks on the board add and remove this combo's keys. */
  picking: boolean;
  onPicking: (on: boolean) => void;
  onBack: () => void;
  /** Shows the new layout. Never rejects for a failed read: the change is written, so the Viewer says so with Show the new layout (R6-03). */
  onApplied: (result: ApplyResponse, changes: ChangeOp[]) => Promise<void>;
  busy?: boolean;
  onSaving?: (saving: boolean) => void;
  onStale: () => void;
}

const fieldNames = { name: "name", positions: "keys", layerIds: "layers", output: "action", timeoutMs: "timing" };

function fieldValue(layout: Layout, combo: ComboDraft, field: ComboField) {
  switch (field) {
    case "name": return combo.name || "Automatic name";
    case "positions": return comboKeys(layout, combo) || "No keys";
    case "layerIds": return layersText(layout, combo.layerIds);
    case "output": return combo.output ? cardTitle(combo.output, layout) : "No action";
    case "timeoutMs": return combo.timeoutMs ? `${combo.timeoutMs} ms` : "Default timing";
  }
}

export function ComboEditor(props: EditorProps) {
  const { layout, draft, busy, onDraft, onBack } = props;
  const saved = layout.combos.find((combo) => combo.id === draft.id);
  const update = useMemo(() => saved && !busy ? refreshComboDraft(draft, saved) : null, [draft, saved, busy]);
  useLayoutEffect(() => {
    if (update && !update.conflict) onDraft(update.merged);
  }, [update, onDraft]);
  const unavailable = draft.isNew ? saved !== undefined : saved === undefined;
  if (!busy && unavailable) {
    const again = () => {
      const { source, ...values } = draft;
      onDraft({ ...values, id: newComboId(layout), isNew: true });
    };
    return (
      <section className="combo-pane" aria-label="Combo changed">
        <SheetHead title={draft.isNew ? "Another combo was added" : "This combo was deleted"} closeLabel="Discard this draft"
          lead="You can keep your draft as a new combo. Nothing has been saved yet." onClose={onBack} />
        <div className="sheet-body">
          <button className="button" type="button" onClick={again}>Continue as a new combo</button>
        </div>
      </section>
    );
  }
  if (update?.conflict) {
    const { conflict, mine, theirs } = update;
    return (
      <section className="combo-pane" aria-label="Combo changed">
        <SheetHead title={`Choose the ${fieldNames[conflict]}`} closeLabel="Discard this draft" onClose={onBack}
          lead={`${comboKeys(layout, theirs) || "This combo"} changed while you were editing. Choose what to keep in your draft.`} />
        <div className="sheet-body">
          <div className="combo-options">
            <button className="sheet-row" type="button" onClick={() => onDraft(theirs)}>
              <span className="sheet-row-meta">Use the saved {fieldNames[conflict]}</span>
              <strong>{fieldValue(layout, theirs, conflict)}</strong>
            </button>
            <button className="sheet-row" type="button" onClick={() => onDraft(mine)}>
              <span className="sheet-row-meta">Keep my {fieldNames[conflict]}</span>
              <strong>{fieldValue(layout, mine, conflict)}</strong>
            </button>
          </div>
        </div>
      </section>
    );
  }
  return <ComboForm {...props} />;
}

function ComboForm({ token, layoutRef, revisionId, layout, layerId, draft, onDraft, picking, onPicking, onBack, onApplied, onStale, busy, onSaving }: EditorProps) {
  const [pickerOpen, setPickerOpen] = useState(draft.output === null);
  // Esc, Tab, Backspace and Enter are what combos usually send, and they live on Navigation, so the picker opens there.
  const [tab, setTab] = useState<PickerTab>("navigation");
  const [submitting, setSubmitting] = useState(false);
  const applying = busy || submitting;
  // A failed Apply keeps its code, so the pane offers Restart keyloom and turns Apply off where pressing it fails the same way (R10-07).
  const [error, setError] = useState<PageFailure | null>(null);
  const [review, setReview] = useState<"delete" | "replace" | null>(null);
  const writing = useRef(false);
  const root = useRef<HTMLElement>(null);
  const nameId = useId();
  const timeoutId = useId();

  function focusPicker() {
    const input = root.current?.querySelector<HTMLInputElement>(".picker-search input");
    input?.focus({ preventScroll: true });
    input?.scrollIntoView?.({ block: "nearest" });
  }

  const wasOpen = useRef(pickerOpen);
  useLayoutEffect(() => {
    if (wasOpen.current === pickerOpen) return;
    wasOpen.current = pickerOpen;
    if (pickerOpen) focusPicker();
    else {
      const scroll = root.current?.querySelector(".card-scroll");
      if (scroll) scroll.scrollTop = 0;
      root.current?.querySelector<HTMLButtonElement>(".hero-tap")?.focus({ preventScroll: true });
    }
  }, [pickerOpen]);

  // The picker works on a Draft of the output; the combo keeps the Binding it builds.
  const [pickerDraft, setPickerDraft] = useState<Draft>(() => draftFromBinding(draft.output ?? { kind: "none" }, layout, layerId));
  const outputKey = JSON.stringify(draft.output);
  useEffect(() => {
    setPickerDraft(draftFromBinding(draft.output ?? { kind: "none" }, layout, layerId));
    // Only when the output itself changes from outside (a reset), never on each keystroke of another field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outputKey]);

  function setOutput(next: Draft) {
    setPickerDraft(next);
    setError(null);
    const binding = bindingFromDraft(next, layout);
    onDraft({ ...draft, output: binding });
  }

  function pickOutput(choice: TapPick) {
    setOutput(pickTap(pickerDraft, choice));
    setPickerOpen(false);
  }

  const combo: Combo | null = useMemo(() => {
    if (draft.output === null) return null;
    const name = draft.name.trim() === "" ? comboNameFor(layout, draft.output, draft.isNew ? undefined : draft.id) : draft.name.trim();
    return {
      id: draft.id,
      name,
      positions: [...draft.positions].sort((a, b) => a - b),
      layerIds: draft.layerIds,
      output: draft.output,
      ...(draft.timeoutMs === undefined ? {} : { timeoutMs: draft.timeoutMs }),
    };
  }, [draft, layout]);

  const original = layout.combos.find((candidate) => candidate.id === draft.id);
  const deleting = review === "delete";
  const same = !draft.isNew && !!original && deepEqual(original, combo);
  const problem = combo === null ? null : comboProblem(layout, combo, draft.isNew);
  const ops = deleting && original ? removeComboOps(original.id)
    : combo && !problem && !same ? upsertComboOps(combo) : null;
  const check = useOpsCheck({ token, layoutRef, revisionId, ops });
  const { checkNow } = check;
  useEffect(() => {
    if (deleting) void checkNow();
  }, [deleting, checkNow]);
  const result = check.state.status === "done" ? check.state.result : null;
  const lost = result && !result.ok && original ? dropsToAllow(result) ?? [] : [];
  const losses = lost.map((fn) => functionName(fn, layout));
  const canApply = !!ops && (!!result?.ok || lost.length > 0) && !applying && !applyStopped(error);
  const why = problem ?? (check.state.status === "checking" ? "Checking the change."
    : lost.length ? `This removes the last copy of ${losses.join(", ")}.`
    : result && !result.ok ? result.errors[0]?.plain ?? "Check the problems above." : null);

  async function save() {
    const target = deleting ? original : combo;
    if (writing.current || !target || !ops || !canApply) return;
    if (lost.length && !review) {
      setReview("replace");
      return;
    }
    const summary = comboSummary(layout, target, deleting ? "Removed" : draft.isNew ? "Added" : "Changed");
    const changes = [...ops, ...lost.map((fn): ChangeOp => ({ op: "dropFunction", function: fn, reason: summary }))];
    writing.current = true;
    setSubmitting(true);
    onSaving?.(true);
    setError(null);
    try {
      const applied = await applyChange(token, layoutRef, { baseRevisionId: revisionId, ops: changes, summary });
      await onApplied(applied, changes);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409 && caught.code?.startsWith("stale")) onStale();
      else {
        if (caught instanceof ApiError && caught.validation !== undefined) check.show(caught.validation);
        setError(applyProblem(caught, "This change has problems, listed above. Nothing was saved."));
      }
    } finally {
      writing.current = false;
      setSubmitting(false);
      onSaving?.(false);
    }
  }

  const toggleLayer = (id: string) => {
    const current = draft.layerIds === "all" ? layout.layers.map((layer) => layer.id) : draft.layerIds;
    const next = current.includes(id) ? current.filter((candidate) => candidate !== id) : [...current, id];
    const layers = layersFromChoice(layout, next);
    // Unticking the last layer leaves the combo nowhere to work, so the box stays ticked.
    if (layers !== null) onDraft({ ...draft, layerIds: layers });
  };

  const missing = Math.max(0, MIN_COMBO_KEYS - draft.positions.length);
  const need = missing === 1 ? "Choose one more key on the board." : "Choose two keys on the board.";
  const summaryWord = draft.output === null ? "Choose a key" : cardTitle(draft.output, layout);

  // The keys as their caps show on this layer, and what they send as a cap of its own (23#the-key-card, P2).
  const ctx = { layers: layout.layers, macros: layout.macros, tapDances: layout.tapDances, passthrough: layout.passthrough };
  const layer = layout.layers.find((candidate) => candidate.id === layerId);
  const keyLegends = draft.positions.map((position) => {
    const binding = layer?.bindings[position];
    return binding === undefined ? { kind: "none" as const, tap: "" } : bindingLegend(binding, ctx);
  });
  // A macro's cap shortens what it sends ("⌘…"); the combo's hero has room to show every key it taps (P2 review).
  const outputLegend = (() => {
    if (draft.output === null) return null;
    const legend = bindingLegend(draft.output, ctx);
    if (draft.output.kind !== "macro") return legend;
    const output = draft.output;
    const steps = layout.macros.find((macro) => macro.id === output.macroId)?.steps ?? [];
    const taps = steps.flatMap((step) => (step.op === "tap" && step.code !== undefined ? [bindingLegend({ kind: "key", code: step.code, ...(step.mods === undefined ? {} : { mods: step.mods }) }, ctx).tap] : []));
    return taps.length === 0 ? legend : { ...legend, tap: taps.join(" ") };
  })();
  const title = draft.positions.length === 0 ? (draft.isNew ? "New combo" : draft.name || "Edit combo") : keyLegends.map((legend, i) => legend.tap || "a blank key").join(" + ");
  const where = draft.layerIds === "all" ? "every layer" : draft.layerIds.map((id) => layerDisplayName(layout.layers.find((candidate) => candidate.id === id)?.name ?? id)).join(", ");
  const offer = !missing && draft.output === null;
  const applyText = applying ? "Saving" : lost.length ? "Review change" : draft.isNew ? "Add combo" : "Save combo";

  const issues = check.state.status === "error" || (result && (!result.ok || result.warnings.length > 0))
    ? <Validation token={token} layout={layout} idleNote="" state={check.state} onRecheck={check.recheck} hideLost={lost.length > 0} />
    : null;
  const failure = error && <ApplyProblem token={token} failure={error} className="apply-problem" />;

  return (
    <section ref={root} className="combo-pane combo-editor key-card" aria-label={draft.isNew ? "New combo" : `Combo ${draft.name}`}>
      <header className="card-head">
        <div className="card-heading">
          <h2>{title}</h2>
          <p>{draft.positions.length === 0 ? "Works on" : draft.isNew ? "New combo ·" : "Combo ·"} {where}</p>
        </div>
        <div className="card-tools">
          {!draft.isNew && original && (
            <button type="button" className="card-icon" aria-label="Delete this combo" title="Delete this combo" disabled={applying} onClick={() => { setError(null); setReview("delete"); }}>
              <Trash2 size={15} aria-hidden="true" />
            </button>
          )}
          <button type="button" className="card-icon" aria-label="Close the combo" title="Close (Esc)" disabled={applying} onClick={onBack}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="card-scroll">
      <fieldset className="card-body" disabled={applying}>
        <div className="combo-hero" aria-label={`${title} pressed together`}>
          {keyLegends.map((legend, i) => {
            const position = draft.positions[i];
            const label = legend.tap || "blank key";
            const repeated = keyLegends.some((other, j) => i !== j && legend.tap === other.tap);
            const remove = `Remove ${label}${repeated ? ` from position ${i + 1}` : ""}`;
            const cap = <KeySample position={position} tone={legend.kind} legend={legend} unit={52} />;
            return <span key={position} className="combo-hero-key">
              {i > 0 && <Plus className="combo-hero-op" size={14} aria-hidden="true" />}
              {picking ? <button type="button" className="combo-key-choice" aria-label={remove} title={remove}
                onClick={() => onDraft({ ...draft, positions: draft.positions.filter((candidate) => candidate !== position) })}>
                {cap}<span className="combo-remove"><X size={12} aria-hidden="true" /></span>
              </button> : cap}
            </span>;
          })}
          {Array.from({ length: missing }, (_, i) => <span key={`gap-${i}`} className="combo-hero-key" aria-hidden="true">
            {(keyLegends.length > 0 || i > 0) && <Plus className="combo-hero-op" size={14} />}
            <span className="combo-space" data-next={i === 0 && picking}>{i === 0 && <MousePointerClick size={18} />}</span>
          </span>)}
          <ArrowRight className="combo-hero-op" size={16} aria-hidden="true" />
          <HeroCap
            legend={outputLegend ?? { tap: "Choose" }}
            tapLabel={draft.output === null ? "Choose what the keys send" : `Change what the keys send, now ${summaryWord}`}
            tone={outputLegend?.kind ?? "none"}
            hold={null}
            doubleTap={null}
            tapThenHold={null}
            open={pickerOpen ? "tap" : null}
            draft={!same && draft.output !== null}
            onOpen={() => {
              if (pickerOpen && !draft.output) focusPicker();
              else setPickerOpen(!pickerOpen);
            }}
            label={draft.output === null ? "Choose what they send" : `Sends ${summaryWord}`}
            size={72}
          />
        </div>
        <p className={offer ? "card-sentence combo-offer" : "card-sentence"} aria-live="polite">
          {missing ? picking ? need : "A combo needs at least two keys." : draft.output === null ? "Choose what the keys send together." : `Press them together for ${summaryWord}.`}
        </p>
        {offer && <div className="combo-common" role="group" aria-label="Common combo actions">
          {(["ESCAPE", "TAB", "ENTER", "BACKSPACE"] as const).map((code) => {
            const label = bindingSummary({ kind: "key", code }, layout);
            return <button type="button" key={code} aria-label={`Send ${label}`} onClick={() => pickOutput({ t: "key", code })}>{label}</button>;
          })}
        </div>}
        {(!picking || !missing) && <div className="card-chips">
          <button type="button" className="card-chip" aria-pressed={picking} onClick={() => onPicking(!picking)}>
            <MousePointerClick size={13} aria-hidden="true" />
            {picking ? "Done choosing keys" : "Change keys"}
          </button>
        </div>}

        <div className="card-picker combo-sends" hidden={!pickerOpen && !canToggleTapMods(pickerDraft)}>
          {pickerOpen ? (
            <SlotPicker
              slot="tap"
              tab={tab}
              onTab={setTab}
              layout={layout}
              layerId={layerId}
              keysOnly={false}
              advanced={false}
              selectedIds={new Set()}
              initialLayerAction={pickerDraft.layerAction}
              autoFocus={draft.isNew && !picking}
              token={token}
              layoutRef={layoutRef}
              position={draft.positions[0] ?? 0}
              onPick={pickOutput}
              onUseBinding={(parsed) => {
                setOutput(draftFromBinding(parsed, layout, layerId));
                setPickerOpen(false);
              }}
            />
          ) : null}
          {!pickerOpen && canToggleTapMods(pickerDraft) ? (
            <CardMods row label={pickerDraft.kind === "modifier" ? "Modifiers" : "Sent with it"} mods={tapMods(pickerDraft)} onToggle={(mod) => setOutput(toggleTapMod(pickerDraft, mod))} />
          ) : null}
        </div>

        <details className="combo-more">
          <summary>More</summary>
          <div className="combo-section">
            <label htmlFor={nameId}>Name <span className="muted">Optional</span></label>
            <input id={nameId} value={draft.name} maxLength={60} placeholder={draft.output === null ? "Named from what it sends" : comboNameFor(layout, draft.output, draft.isNew ? undefined : draft.id)} onChange={(event) => onDraft({ ...draft, name: event.target.value })} />
          </div>
          <fieldset className="combo-section combo-layers">
            <legend>Works on</legend>
            <label className="combo-check">
              <input type="checkbox" checked={draft.layerIds === "all"} onChange={() => onDraft({ ...draft, layerIds: draft.layerIds === "all" ? [layerId] : "all" })} />
              All layers
            </label>
            {layout.layers.map((layer) => (
              <label key={layer.id} className="combo-check">
                <input type="checkbox" checked={draft.layerIds === "all" || draft.layerIds.includes(layer.id)} onChange={() => toggleLayer(layer.id)} />
                {layer.name}
              </label>
            ))}
          </fieldset>
          <div className="combo-section">
            <label htmlFor={timeoutId}>Timeout in milliseconds <span className="muted">Blank uses the firmware&apos;s</span></label>
            <input
              id={timeoutId}
              type="number"
              min={1}
              max={1000}
              inputMode="numeric"
              value={draft.timeoutMs ?? ""}
              onChange={(event) => {
                const value = Number.parseInt(event.target.value, 10);
                onDraft({ ...draft, timeoutMs: Number.isFinite(value) && value > 0 ? value : undefined });
              }}
            />
          </div>
        </details>

        {!review && issues}
      </fieldset>
      </div>

      {review && original && <ComboReview
        layout={layout} before={original} after={deleting ? null : combo} discard={deleting && !same} losses={losses}
        checking={check.state.status === "checking"} applying={applying} canApply={canApply}
        onCancel={() => { setReview(null); setError(null); }} onConfirm={() => void save()}>
        {issues}
        {failure}
      </ComboReview>}
      {same && error === null ? null : (
        <footer className="card-foot">
          {!review && (failure ?? (why !== null && !missing && <p className="card-foot-note" role="status">{why}</p>))}
          <div className="card-foot-row">
            <button type="button" className="card-discard" disabled={applying} onClick={onBack}>
              Discard
            </button>
            <button type="button" className="card-apply" disabled={!canApply || !!review} onClick={() => void save()}>
              {applying ? <LoaderCircle size={14} className="spin" aria-hidden="true" /> : null}
              {applyText}
            </button>
          </div>
        </footer>
      )}
    </section>
  );
}
