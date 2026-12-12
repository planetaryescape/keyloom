import { ProviderPicker } from "../chat/ProviderPicker.tsx";
import { useProviderStatus } from "../chat/useProviderStatus.ts";
import { openPlace } from "../shell/open-place.ts";
import { LoaderCircle, Search } from "lucide-react";
import { type ReactNode, useId, useMemo, useState } from "react";
import type { BoardDefinition } from "../../boards/schema.ts";
import { type OptionSpec, baselineOf, currentValue, forcedOn, optionsFor, otherSettings, sourceText } from "../../layout/firmware-options.ts";
import { type SettingEdit, settingsChange } from "../../layout/settings-ops.ts";
import type { LayerLighting, Layout } from "../../layout/schema.ts";
import { ApiError } from "../api.ts";
import { applyChange } from "../api-write.ts";
import { useOpsCheck } from "../editor/useCheck.ts";
import { ApplyProblem, applyProblem, applyStopped } from "../editor/ApplyProblem.tsx";
import { Validation } from "../editor/Validation.tsx";
import type { PageFailure } from "../shell/unexpected.ts";
import type { Pinned } from "../keyboard/colourway.ts";
import { ColourwaySetting } from "./ColourwaySetting.tsx";
import { LightingSection } from "./LightingSection.tsx";
import { SettingRow } from "./SettingRow.tsx";
import { type LightingDraft, lightingOps, lightingWords } from "./lighting-ops.ts";
import { SheetHead } from "../shell/Sheet.tsx";
import "./settings.css";

interface Props {
  token: string;
  layoutRef: string;
  layout: Layout;
  board: BoardDefinition;
  revisionId: string;
  advanced: boolean;
  /** The staged layer colours live above, so the board can draw them before they are applied. */
  lighting: LightingDraft;
  onLighting: (layerId: string, lighting: LayerLighting | null | undefined) => void;
  currentLayerId: string;
  onShowLayer: (layerId: string) => void;
  /** The offer to read Oryx colours into the model, shown above the layer colours when there are some to read (D-193). */
  offer?: ReactNode;
  onClose: () => void;
  /** Shows the new layout. Never rejects for a failed read: the change is written, so the Viewer says so with Show the new layout (R6-03). */
  onApplied: (summary: string) => Promise<void>;
  onStale: () => void;
  /** The drawn board's pinned colourway (D-395), applied at once and kept per board in this browser. */
  colourway: Pinned;
  onColourway: (part: "case" | "caps", id: string | null) => void;
  boardName: string;
}

const GROUPS = ["Typing feel", "Keys", "Power", "Pairing"] as const;

// Firmware-wide options on one page, each with its default and when to change it (D-103). The edits are staged, checked by
// the validator and applied as one change set, so a slider can be moved around freely and nothing is saved until Apply.
export function SettingsPane(props: Props) {
  const { token, layoutRef, layout, board, revisionId, advanced, lighting, onLighting, onClose, onApplied, onStale } = props;
  const search = useId();
  const provider = useProviderStatus(token);
  const [filter, setFilter] = useState("");
  const [staged, setStaged] = useState<ReadonlyMap<string, number | boolean>>(new Map());
  const [applying, setApplying] = useState(false);
  // A failed Apply keeps its code, so the pane offers Restart keyloom and turns Apply off where pressing it fails the same way (R10-07).
  const [problem, setProblem] = useState<PageFailure | null>(null);

  const specs = useMemo(() => optionsFor(board), [board]);
  // A forced setting shows what the firmware gets, even when an earlier staged edit disagrees (a Caps Word key added after staging).
  const valueOf = (spec: OptionSpec) => (forcedOn(spec, layout) === null ? staged.get(spec.key) : undefined) ?? currentValue(spec, layout, board);
  const edits = useMemo<SettingEdit[]>(() => specs.flatMap((spec) => (staged.has(spec.key) ? [{ spec, value: staged.get(spec.key) as number | boolean }] : [])), [specs, staged]);
  const change = useMemo(() => settingsChange(layout, board, edits), [layout, board, edits]);
  const colourOps = useMemo(() => lightingOps(layout, lighting), [layout, lighting]);
  const ops = useMemo(() => {
    const all = [...(change?.ops ?? []), ...colourOps];
    return all.length === 0 ? null : all;
  }, [change, colourOps]);
  const summary = [...(change === null ? [] : [change.summary.replace(/^Settings: /, "")]), ...lightingWords(layout, lighting)].join("; ");
  const check = useOpsCheck({ token, layoutRef, revisionId, ops });
  const result = check.state.status === "done" ? check.state.result : null;
  const canApply = ops !== null && result !== null && result.ok && !applying && !applyStopped(problem);

  const needle = filter.trim().toLowerCase();
  const matches = (spec: OptionSpec) => needle === "" || `${spec.label} ${spec.words} ${spec.group} ${advanced ? spec.key : ""}`.toLowerCase().includes(needle);
  const shown = specs.filter(matches);
  const others = otherSettings(layout, board).filter((s) => needle === "" || s.key.toLowerCase().includes(needle));
  const colourways = board.display?.colourways;
  const showAgent = needle === "" || "agent model provider chatgpt chat gpt codex openai openrouter anthropic api key sign in".includes(needle);
  const showColourway = colourways !== undefined && (needle === "" || "your keyboard's colour colourway color black white grey theme case keycaps caps".includes(needle));
  const showLighting = needle === "" || "layer colours colors lighting led rgb on-screen display".includes(needle) || "colour".includes(needle);

  function stage(spec: OptionSpec, value: number | boolean) {
    setProblem(null);
    setStaged((previous) => {
      const next = new Map(previous);
      // Back to what the layout already does is no edit at all.
      if (value === currentValue(spec, layout, board)) next.delete(spec.key);
      else next.set(spec.key, value);
      return next;
    });
  }

  function reset() {
    setStaged(new Map());
    for (const layerId of lighting.keys()) onLighting(layerId, undefined);
    setProblem(null);
  }

  async function apply() {
    if (!canApply || ops === null) return;
    setApplying(true);
    setProblem(null);
    try {
      await applyChange(token, layoutRef, { baseRevisionId: revisionId, ops, summary: `Settings: ${summary}`.slice(0, 200) });
      setStaged(new Map());
      await onApplied(`Settings: ${summary}`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code?.startsWith("stale")) onStale();
      else {
        if (error instanceof ApiError && error.validation !== undefined) check.show(error.validation);
        setProblem(applyProblem(error, "This change has problems, listed below. Nothing was saved."));
      }
    } finally {
      setApplying(false);
    }
  }

  const keptFor = (spec: OptionSpec) => change?.keptOwn.filter((k) => k.label === spec.label).map((k) => k.profile) ?? [];
  const blockedBy = (spec: OptionSpec): string | null => {
    const need = spec.needs === undefined ? undefined : specs.find((s) => s.key === spec.needs);
    return need !== undefined && valueOf(need) !== true ? `Turn on ${need.label} first; this does nothing without it.` : null;
  };

  return (
    <section className="settings-pane" aria-label="Settings">
      <SheetHead title="Settings" lead="Choose a model and tune your keyboard. For one key, open its card." closeLabel="Close the settings" onClose={onClose} />
      <div className="settings-search">
        <Search size={14} aria-hidden="true" />
        <label htmlFor={search} className="sr-only">Filter the settings</label>
        <input id={search} type="search" placeholder="Find a setting or model" value={filter} onChange={(event) => setFilter(event.target.value)} />
      </div>
      <div className="settings-body">
        {showAgent ? (
          <section className="settings-group settings-agent" aria-label="Agent">
            <h3>Agent for new conversations</h3>
            {provider.status && !provider.failed ? (
              <ProviderPicker token={token} status={provider.status} pinned={null} onChanged={provider.replace} onReload={provider.reload} />
            ) : provider.failed ? (
              <button type="button" className="link-button" onClick={() => provider.reload()}>Couldn’t read the model. Try again</button>
            ) : <span role="status">Checking available models…</span>}
          </section>
        ) : null}
        {colourways === undefined || !showColourway ? null : (
          <ColourwaySetting boardName={props.boardName} colourways={colourways} value={props.colourway} onChange={props.onColourway} />
        )}
        {GROUPS.map((group) => {
          const rows = shown.filter((spec) => spec.group === group);
          if (rows.length === 0) return null;
          return (
            <section key={group} className="settings-group" aria-label={group}>
              <h3>{group}</h3>
              {rows.map((spec) => {
                const value = valueOf(spec);
                const forced = forcedOn(spec, layout);
                return (
                  <SettingRow
                    key={spec.key}
                    spec={spec}
                    value={value}
                    baseline={baselineOf(spec, layout, board)}
                    blockedBy={blockedBy(spec)}
                    forced={forced}
                    changed={value !== baselineOf(spec, layout, board) && forced === null}
                    staged={staged.has(spec.key)}
                    advanced={advanced}
                    keptOwn={staged.has(spec.key) ? keptFor(spec) : []}
                    sourceText={sourceText(spec, layout)}
                    onChange={(next) => stage(spec, next)}
                  />
                );
              })}
            </section>
          );
        })}
        {props.offer}
        {showLighting ? (
          <LightingSection board={board} layout={layout} draft={lighting} onChange={onLighting} currentLayerId={props.currentLayerId} onShowLayer={props.onShowLayer} />
        ) : null}
        {shown.length === 0 && !showAgent && !showLighting && !showColourway && others.length === 0 ? <p className="muted settings-empty">Nothing matches &ldquo;{filter}&rdquo;.</p> : null}
        <OtherSettings passthrough={layout.passthrough} settings={others} />
      </div>
      {/* Apply appears only once something changed, and says the change in words (23#shared-patterns). */}
      {ops === null ? null : (
        <footer className="settings-foot">
          {problem === null ? <p className="settings-summary" aria-live="polite">{summary}</p> : <ApplyProblem token={token} failure={problem} className="apply-problem" />}
          <Validation token={token} layout={layout} idleNote="" state={check.state} onRecheck={check.recheck} />
          <div className="settings-actions">
            <button type="button" className="sheet-action" disabled={applying} onClick={reset}>Undo these</button>
            <button type="button" className="bar-apply" disabled={!canApply} onClick={() => void apply()}>
              {applying ? <LoaderCircle size={14} className="spin" aria-hidden="true" /> : null}
              {applying ? "Applying" : "Apply"}
            </button>
          </div>
        </footer>
      )}
    </section>
  );
}

// Everything the layout sets that the page has no control for, so nothing is hidden: the other options it writes, and the
// code and build files it keeps as written (D-103).
export function OtherSettings({ passthrough, settings }: { passthrough: Layout["passthrough"]; settings: Layout["settings"] }) {
  const kept = passthrough.filter((p) => p.anchor !== "file" || p.file !== "rules.mk");
  const rules = (passthrough.find((p) => p.file === "rules.mk")?.source ?? "")
    .split("\n")
    .flatMap((line) => {
      const m = /^\s*([A-Z0-9_]+)\s*[:?]?=\s*(.*?)\s*$/.exec(line);
      return m ? [{ key: m[1] as string, value: m[2] as string }] : [];
    });
  if (settings.length === 0 && kept.length === 0 && rules.length === 0) return null;
  return (
    <details className="settings-other">
      <summary>Also in this layout, read only</summary>
      {/* The chat is the only way to change these, so its name opens it, as SettingRow's does (R1-23, D-508). */}
      <p className="muted">
        These are written as they came in. <button type="button" className="link-button" onClick={() => openPlace("chat")}>Ask the chat</button> to change one, or leave them.
      </p>
      {settings.length === 0 ? null : (
        <dl>
          {settings.map((s) => (
            <div key={s.key}><dt>{s.key}</dt><dd>{typeof s.value === "boolean" ? (s.value ? "on" : "off") : String(s.value)}</dd></div>
          ))}
        </dl>
      )}
      {rules.length === 0 ? null : (
        <>
          <h4>Build switches (rules.mk)</h4>
          <dl>{rules.map((r, i) => <div key={`${r.key}${i}`}><dt>{r.key}</dt><dd>{r.value}</dd></div>)}</dl>
        </>
      )}
      {kept.length === 0 ? null : (
        <>
          <h4>Code kept as written</h4>
          <ul>{kept.map((p) => <li key={`${p.file}:${p.anchor}`}>{p.file}: {p.anchor}</li>)}</ul>
        </>
      )}
    </details>
  );
}
