import { ArrowLeft, ArrowRight, ChevronDown, ClipboardCheck, LoaderCircle, Play, RotateCw, X } from "lucide-react";
import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { FingerReadout, LabPassage, LabReadout } from "../../api/lab.ts";
import type { ProposalCard } from "../../api/http.ts";
import { formatWhen } from "../history/words.ts";
import { firstExercise, type PracticePassage, type ShowGuide } from "./practice-prompt.ts";
import type { Lab } from "./useLab.ts";
import { Listening } from "./Listening.tsx";
import { SessionHistory } from "./SessionHistory.tsx";
import { ReplayCounts, ReplayScope, TimingExample } from "./Replay.tsx";
import type { Pair } from "./usePracticeKeys.ts";
import { clock, LAB_NEEDS_DOCKER, labApplyFailure, labFixClosed, labFixes, labNeedsDocker, labProblemText, noProposalWords, notProposed, READ_WITH_FIXES } from "./lab-words.ts";
import { NeedsDocker } from "../review/WorkloadTests.tsx";
import { ApiError } from "../api.ts";
import { RestartKeyloom } from "../shell/RestartKeyloom.tsx";
import { UnexpectedWayOut } from "../shell/UnexpectedWayOut.tsx";
import { useFocusOnOpen } from "../shell/useFocusOnOpen.ts";
import "./lab.css";

const FINGER_ORDER = ["left-pinky", "left-ring", "left-middle", "left-index", "left-thumb", "right-thumb", "right-index", "right-middle", "right-ring", "right-pinky"];
const fingerWords = (f: string) => f.replace("-", " ");

// ---------------------------------------------------------------------------------------------------------------------------------
// Over the stage: choosing a passage, the passage while listening, and reading it back (l1, l2 in the comps).

/**
 * What the lab's problem line can do: put keyloom's build on the keyboard, by sync or by Build and flash (R1-19), and open macOS's Input
 * Monitoring pane (R3-09).
 */
type LabFixHandlers = { onSync: () => void; onOpenRelease: () => void; onOpenInputMonitoring: () => void };

type LabStart = {
  lab: Lab;
  initialPassage?: PracticePassage;
  onGuide?: ShowGuide | undefined;
  boardName: string;
  phone: boolean;
  onClose: () => void;
  review?: { open: () => void; detail: string | undefined };
  fixes: LabFixHandlers;
};

export function LabStage({ onType, onPrompt, ...start }: LabStart & { onType: (ch: string) => void; onPrompt?: (pair: Pair) => () => void }) {
  const { lab, boardName } = start;
  const { phase } = lab;
  if (phase.kind === "start") return <StartCard key={start.initialPassage ?? "starter"} {...start} />;
  if (phase.kind === "listening") return <Listening lab={lab} boardName={boardName} startedAt={phase.startedAt} passage={phase.passage} onType={onType} onPrompt={onPrompt} />;
  if (phase.kind === "reading") {
    return (
      <div className="lab-pill-row">
        <span className="lab-pill"><LoaderCircle size={13} className="spin" aria-hidden="true" />Playing your typing back through the board…</span>
      </div>
    );
  }
  return null;
}

function PassageExample({ passage, onGuide }: { passage: LabPassage; onGuide: ShowGuide | undefined }) {
  const guide = useMemo(() => firstExercise(passage), [passage]);
  useLayoutEffect(() => guide ? onGuide?.(guide) : undefined, [guide, onGuide]);
  if (!guide) return null;
  return (
    <span className="lab-passage-preview">
      {guide.hold && <>Hold <kbd>{guide.hold.toUpperCase()}</kbd> and tap </>}
      {[...guide.taps.toUpperCase()].map((tap, i) => <kbd key={i}>{tap}</kbd>)}
    </span>
  );
}

function StartCard({ lab, initialPassage = "starter", onGuide, boardName, phone, onClose, review, fixes }: LabStart) {
  const root = useRef<HTMLElement>(null);
  useFocusOnOpen(root, "lab");
  const group = useId();
  const [chosenId, setChosenId] = useState<string>(lab.interrupted?.text !== undefined ? "own" : lab.interrupted?.passageId ?? initialPassage);
  const [own, setOwn] = useState(lab.interrupted?.text ?? "");
  // The built-in passages: the starter, home row rolls and holds, each finger on its own, and BK's own text.
  const offered = ["starter", "home-row-rolls", "home-row-holds", "finger-drill"].flatMap((id) => lab.passages.filter((p) => p.id === id));
  const shown = offered.length > 0 ? offered : lab.passages.slice(0, 4);
  const choice = chosenId === "own" || shown.some((passage) => passage.id === chosenId) ? chosenId : shown[0]?.id ?? "own";
  const canRecord = lab.canRecord?.ok === true && !phone;
  const needsText = choice === "own" && own.trim() === "";
  const pending = lab.startPending || lab.discardPending;
  const blocked = pending || lab.problemCode === "cancel_failed" || lab.problemCode === "cancel_stuck" || lab.problemCode === "recording_running";
  const disconnected = lab.problemCode === "not_connected" || lab.problemCode === "connection_lost";
  const offerReview = !blocked && !lab.loadFailed && (disconnected || (lab.problem === null && (phone || lab.canRecord?.ok === false)));
  const reviewAction = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (disconnected && offerReview) reviewAction.current?.scrollIntoView?.({ block: "nearest" });
  }, [disconnected, offerReview, phone]);
  return (
    <section ref={root} className="lab-card lab-start" aria-label="Typing lab">
      <header className="lab-head">
        <h2>Typing lab</h2>
        <button type="button" className="sheet-close" aria-label="Close the typing lab" onClick={onClose}><X size={16} aria-hidden="true" /></button>
      </header>
      {canRecord ? (
        <p className="lab-lead">Choose what to try on your {boardName}. Your recording stays on this computer.</p>
      ) : (
        phone ? <p className="lab-lead">To record, open the typing lab in a wider window on the computer running keyloom.</p> :
          lab.canRecord?.why ? <p className="lab-lead">{lab.canRecord.why}</p> :
          lab.problem === null ? <p className="lab-lead" role="status">Loading passages…</p> : null
      )}
      {canRecord ? (
        <>
          {choice !== chosenId && initialPassage !== "starter" && <p className="lab-note" role="status">That exercise is unavailable on this layout. Choose another passage.</p>}
          <fieldset className="lab-choices" disabled={pending}>
            <legend className="sr-only">What to type</legend>
            {shown.map((p) => (
              <label key={p.id} className="lab-choice">
                <input className="sr-only" type="radio" name={group} value={p.id} checked={choice === p.id} onChange={() => setChosenId(p.id)} />
                <strong>{p.id === "finger-drill" ? "How fast is each finger" : p.title}</strong>
                <span>{p.why}</span>
                {choice === p.id && <PassageExample passage={p} onGuide={onGuide} />}
              </label>
            ))}
            <label className="lab-choice">
              <input className="sr-only" type="radio" name={group} value="own" checked={choice === "own"} onChange={() => setChosenId("own")} />
              <strong>Your own text</strong>
              <span>Paste something you write.</span>
            </label>
          </fieldset>
          {choice === "own" ? <textarea className="lab-own" aria-label="Your own text" maxLength={4000} value={own} disabled={pending} placeholder="Paste a paragraph you would normally type" onChange={(e) => setOwn(e.target.value)} /> : null}
          <div className="lab-actions">
            <span className="lab-note">Start listening records this keyboard. Press Esc to discard. Never type a password here.</span>
            <button type="button" className="sheet-action" onClick={onClose}>Not now</button>
            <button type="button" className="bar-apply" disabled={blocked || needsText} aria-describedby={needsText ? "lab-own-why" : undefined}
              onKeyDown={(event) => { if (event.key === "Enter" && event.repeat) event.preventDefault(); }}
              onClick={() => void lab.start(choice === "own" ? { text: own } : { passageId: choice })}>
              {lab.discardPending ? "Discarding…" : lab.startPending ? "Starting…" : "Start listening"}
            </button>
          </div>
          {/* Your own text needs the text before keyloom can listen; the line says so (R6-24). */}
          {needsText ? <p id="lab-own-why" className="lab-note">Paste up to 4,000 characters. The lab uses lowercase letters, digits and basic punctuation.</p> : null}
        </>
      ) : null}
      {lab.problem === null ? null : labNeedsDocker(lab.problemCode) ? (
        // The same Install, Start or Open as Build and flash, then Read it again for the recording that stopped (R6-02).
        <div role="alert"><NeedsDocker token={lab.token} busy={false} onRetry={() => lab.readAgain?.()} words={LAB_NEEDS_DOCKER} /></div>
      ) : <p className="lab-problem" role="alert">{lab.loadFailed ? lab.problem : labProblemText(lab.problemCode, lab.problem, boardName)}</p>}
      {lab.problem === null ? null : (() => {
        const shown = labFixes(lab.problemCode, lab.loadFailed).filter((fix) => fix.id !== "read_again" || lab.readAgain !== null);
        if (shown.length === 0) return null;
        const run = { sync_now: fixes.onSync, open_release: fixes.onOpenRelease, reload: lab.reload, open_input_monitoring: fixes.onOpenInputMonitoring, read_again: () => lab.readAgain?.(), stop_recording: () => void lab.cancel() };
        return (
          <div className="lab-fixes">
            {shown.map((fix, i) => fix.id === "restart"
              // The app restarts keyloom itself; a terminal gets the line to run there (R5-15).
              ? <RestartKeyloom key={fix.id} token={lab.token} primary={i === 0} />
              : <button key={fix.id} type="button" className={i === 0 ? "button button-primary" : "button"} onClick={run[fix.id]}>{fix.label}</button>)}
          </div>
        );
      })()}
      {review && offerReview && (
        <button ref={reviewAction} type="button" className="lab-review" onClick={review.open}>
          <ClipboardCheck size={16} aria-hidden="true" />
          <span>Review saved layout<small>{review.detail ?? "Check for problems without recording"}</small></span>
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}
      <SessionHistory lab={lab} blocked={blocked} />
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Beside the board: what your hands do, one finding, or a fix being tried (l3 to l5).

export function LabPanel({ lab, heat, onHeat, onApply, onClose }: {
  lab: Lab;
  heat: "speed" | "errors";
  onHeat: (mode: "speed" | "errors") => void;
  onApply: (proposal: ProposalCard) => Promise<void>;
  onClose: () => void;
}) {
  const returnTo = useRef<string | null>(null);
  const fixId = useId();
  const { phase } = lab;
  if (phase.kind !== "readout") return null;
  const { readout, session } = phase;
  if (phase.trying !== null) {
    const s = readout.suggestions[phase.trying];
    if (s !== undefined) return <TryFix token={lab.token} suggestion={s} onBack={() => lab.tryFix(null)} onAgain={lab.again} onApply={onApply} />;
  }
  const renderFix = (i: number) => {
    const s = readout.suggestions[i];
    if (!s) return null;
    const anchor = `${session.id}-${i}`;
    return (
      <div key={anchor} className="lab-fix">
        <p id={`${fixId}-${i}`}><strong>{s.title}</strong></p>
        <p className="lab-note">{fixResult(s)}</p>
        {s.proposal === null ? <p className="lab-note">{noProposalWords(s.problem)}</p> : (
          <button
            type="button"
            className="bar-apply"
            aria-describedby={`${fixId}-${i}`}
            ref={(button) => {
              if (button && returnTo.current === anchor) {
                returnTo.current = null;
                button.focus();
              }
            }}
            onClick={() => {
              returnTo.current = anchor;
              lab.tryFix(i);
            }}
          >
            {s.proposal.status === "proposed" ? "Try the fix" : "View replay"}
          </button>
        )}
      </div>
    );
  };
  const drill = readout.passageId === "finger-drill";
  const fingers = <Fingers readout={readout} heat={heat} onHeat={onHeat} />;
  return (
    <section className="lab-panel" aria-label="What your hands do">
      <header className="lab-head">
        <div>
          <h2>What your hands do</h2>
          <p className="lab-lead">From {clock(session.endedAt - session.startedAt)} of typing, {formatWhen(session.startedAt, Date.now()).toLowerCase()} · {readout.presses} keys</p>
        </div>
        <button type="button" className="sheet-close" aria-label="Close the typing lab" onClick={onClose}><X size={16} aria-hidden="true" /></button>
      </header>
      <div className="lab-body" role="region" aria-label="Typing results" tabIndex={0}>
        {/* Per finger is the headline (D-314): the sentence naming the slowest and the most error-prone finger comes first. After a
            finger drill the fingers block follows it (BK: "test how fast each finger is"); otherwise the misfires do. */}
        <p className="lab-headline">{readout.fingersLead}</p>
        {readout.comparison ? (
          <p className="lab-note">
            Compared with your earlier session ({readout.comparison.revisionChanged ? "after a layout change" : "same layout"}): misfires {readout.comparison.misfiresBefore} → {readout.comparison.misfiresAfter}, total errors {readout.comparison.errorsBefore} → {readout.comparison.errorsAfter} ({readout.comparison.verdict}).
            {readout.comparison.verdict === "regressed" ? " Consider reverting or adjusting the change." : ""}
          </p>
        ) : null}
        {drill ? fingers : null}
        <Findings readout={readout} open={phase.open} onOpen={lab.openFinding} renderFix={renderFix} />
        {readout.suggestions.some(notProposed) ? (
          <button type="button" className="sheet-action" onClick={() => void lab.showSession(session.id, true)}><RotateCw size={13} aria-hidden="true" />{READ_WITH_FIXES}</button>
        ) : null}
        {drill ? null : fingers}
        {readout.notes.length === 0 ? null : <p className="lab-note">{readout.notes.join(" ")}</p>}
      </div>
      <footer className="lab-foot">
        <button type="button" className="sheet-action" onClick={lab.again}><Play size={13} aria-hidden="true" />Type again</button>
      </footer>
    </section>
  );
}

/** The fingers block (D-314): one sentence naming the slowest and the most error-prone finger, then each finger's speed and errors. */
function Fingers({ readout, heat, onHeat }: { readout: LabReadout; heat: "speed" | "errors"; onHeat: (m: "speed" | "errors") => void }) {
  // All ten fingers, so a finger the passage never used reads as such instead of going missing.
  const rows = FINGER_ORDER.map((f) => readout.fingers.find((r) => r.finger === f) ?? null);
  const slowest = Math.max(1, ...rows.map((r) => r?.medianMs ?? 0));
  return (
    <div className="lab-fingers">
      <div className="lab-fingers-head">
        <h3>Your fingers</h3>
        <div className="lab-toggle" role="radiogroup" aria-label="What the board shows">
          {(["speed", "errors"] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={heat === m} onClick={() => onHeat(m)}>{m === "speed" ? "Speed" : "Errors"}</button>
          ))}
        </div>
      </div>
      <ol className="lab-finger-rows">
        {rows.map((r: FingerReadout | null, i) => r === null ? (
          <li key={FINGER_ORDER[i]} className="lab-finger-unused">
            <span className="lab-finger-name">{fingerWords(FINGER_ORDER[i] as string)}</span>
            <span className="lab-bar" aria-hidden="true" />
            <span className="lab-num">–</span>
            <span className="lab-num">not typed</span>
          </li>
        ) : (
          <li key={r.finger}>
            <span className="lab-finger-name">{fingerWords(r.finger)}</span>
            <span className="lab-bar" aria-hidden="true"><i style={{ width: `${(r.medianMs / slowest) * 100}%` }} /></span>
            <span className="lab-num">{r.medianMs === 0 ? "–" : `${Math.round(r.medianMs)} ms`}</span>
            <span className="lab-num" title={`${r.typos} typos, ${r.misfires} misfires`}>{r.errors === 0 ? "no errors" : `${r.errors} ${r.errors === 1 ? "error" : "errors"}`}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function fixResult({ removed, before, introduced }: LabReadout["suggestions"][number]) {
  const count = removed === before ? removed : `${removed} of ${before}`;
  return `${count} ${before === 1 ? "misfire" : "misfires"} removed, ${introduced || "none"} added`;
}

function Findings({ readout, open, onOpen, renderFix }: {
  readout: LabReadout;
  open: string | null;
  onOpen: Lab["openFinding"];
  renderFix: (index: number) => ReactNode;
}) {
  const findings = readout.findings.filter((f) => f.kind !== "slow-finger" && f.kind !== "errors-by-finger");
  const fixes = readout.suggestions.map(({ example }, index) => ({ example, index }));
  const relatedTo = (finding: LabReadout["findings"][number]) => fixes.filter(({ example }) => example && finding.positions.includes(example.position));
  const current = findings.find((finding) => finding.id === open);
  const shown = current ? relatedTo(current) : [];
  const remaining = fixes.filter((fix) => !shown.includes(fix));
  const rows = findings.map((finding) => {
    const active = finding.id === open;
    const related = relatedTo(finding);
    const example = related[0]?.example;
    if (finding.positions.length === 0) return <li key={finding.id} className="lab-note">{finding.sentence}</li>;
    return (
      <li key={finding.id}>
        <button type="button" className="lab-finding" aria-expanded={example ? active : undefined} aria-pressed={example ? undefined : active} onClick={() => onOpen(active ? null : finding.id)}>
          <i className="lab-dot" aria-hidden="true" />
          <span>{finding.sentence}</span>
          {example && <ChevronDown size={14} aria-hidden="true" />}
        </button>
        {active && example && (
          <div className="lab-finding-more">
            <TimingExample example={example} />
            {related.map(({ index }) => renderFix(index))}
          </div>
        )}
      </li>
    );
  });
  return (
    <>
      {rows.length === 0 && fixes.length === 0 ? <p className="lab-note">Nothing went wrong with the timing in this recording.</p> : null}
      {rows.length > 0 && <ul className="lab-findings">{rows[0]}</ul>}
      {remaining.length > 0 && (
        <div className="lab-suggestions">
          <h3>{shown.length ? "Other fixes" : "Fixes tested on this recording"}</h3>
          {remaining.map(({ index }) => renderFix(index))}
        </div>
      )}
      {rows.length > 1 && <ul className="lab-findings" aria-label="More findings">{rows.slice(1)}</ul>}
    </>
  );
}

function TryFix({ token, suggestion: s, onBack, onAgain, onApply }: { token: string; suggestion: LabReadout["suggestions"][number]; onBack: () => void; onAgain: () => void; onApply: (p: ProposalCard) => Promise<void> }) {
  const root = useRef<HTMLElement>(null);
  useFocusOnOpen(root, s.title);
  const [applying, setApplying] = useState(false);
  // A failed Apply says why beside the button, with the way on (R3-02): Type again for a layout that changed, Try again otherwise.
  const [failed, setFailed] = useState<ReturnType<typeof labApplyFailure> | null>(null);
  const apply = () => {
    if (s.proposal === null) return;
    setApplying(true);
    setFailed(null);
    void onApply(s.proposal)
      .catch((error: unknown) => setFailed(labApplyFailure(error instanceof ApiError ? error : { message: error instanceof Error ? error.message : "" })))
      .finally(() => setApplying(false));
  };
  const e = s.example;
  const closed = s.proposal === null ? null : labFixClosed(s.proposal.status);
  // A fix already applied, replaced or turned down can't be applied again, so it says why and offers Type again (review of #283).
  // A fix with no proposal to apply says why and offers Type again in Apply's place (R10-12).
  const shown = failed ?? (s.proposal === null ? { text: noProposalWords(s.problem), next: "again" as const } : closed === null ? null : { text: closed, next: "again" as const });
  return (
    <section ref={root} className="lab-panel lab-preview" aria-label={s.title}>
      <header className="lab-head">
        <button type="button" className="sheet-action lab-back" onClick={onBack} disabled={applying}><ArrowLeft size={13} aria-hidden="true" />Results</button>
        {s.proposal?.status === "proposed" && <span className="lab-legend">{applying ? "Applying…" : "Preview · Not applied"}</span>}
      </header>
      <section className="lab-body" aria-label="Replay results" tabIndex={0}>
        <h2>{s.title}</h2>
        <ReplayScope suggestion={s} />
        <ReplayCounts suggestion={s} />
        {e === null ? null : <TimingExample example={e} />}
        {s.proposal !== null && (
          <details className="lab-explain">
            <summary>Replay details</summary>
            <p>{s.proposal.explanation}</p>
          </details>
        )}
        {shown === null ? null : <p className="lab-problem" role={failed === null ? "status" : "alert"}>{shown.text}</p>}
      </section>
      <footer className="lab-foot">
        <button type="button" className="sheet-action" onClick={onBack} disabled={applying}>Not this</button>
        {/* Restart keyloom, and the log for an exception, beside a failure no screen planned for (R9-05). Apply stays the Try again. */}
        {failed?.failure === undefined ? null : <UnexpectedWayOut token={token} failure={failed.failure} primary={failed.next === "restart"} />}
        {shown?.next === "again" ? (
          <button type="button" className="bar-apply" onClick={onAgain}><Play size={13} aria-hidden="true" />Type again</button>
        ) : shown?.next === "restart" ? null : (
          <button type="button" className="bar-apply" disabled={s.proposal === null || applying} onClick={apply}>
            {applying ? <LoaderCircle size={14} className="spin" aria-hidden="true" /> : null}
            {failed === null ? "Apply" : "Try again"}
          </button>
        )}
      </footer>
    </section>
  );
}
