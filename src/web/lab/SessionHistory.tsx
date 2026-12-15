import { ChevronRight, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { LabSession } from "../../api/lab.ts";
import { ConfirmDialog } from "../configs/ConfigDialogs.tsx";
import { formatWhen } from "../history/words.ts";
import { clock } from "./lab-words.ts";
import type { Lab } from "./useLab.ts";

const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });

function duration(session: LabSession) {
  const ms = Math.max(0, session.endedAt - session.startedAt);
  return ms < 1000 ? `${Math.round(ms)} ms` : clock(ms);
}

export function SessionHistory({ lab, blocked }: { lab: Lab; blocked: boolean }) {
  const [limit, setLimit] = useState(3);
  const [confirm, setConfirm] = useState<LabSession | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstNew = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const shown = lab.sessions.slice(0, limit);
  const more = Math.min(10, lab.sessions.length - limit);
  const title = (session: LabSession) => session.passageId === "custom" ? "Your own text"
    : lab.passages.find((p) => p.id === session.passageId)?.title ?? "Typing practice";
  useLayoutEffect(() => {
    if (firstNew.current === null) return;
    const first = root.current?.querySelectorAll("li").item(firstNew.current);
    firstNew.current = null;
    first?.querySelector<HTMLElement>(".lab-past-row")?.focus();
    first?.scrollIntoView?.({ block: "start" });
  }, [limit]);
  function showMore() {
    firstNew.current = limit;
    setLimit(limit + more);
  }
  useLayoutEffect(() => {
    const button = trigger.current;
    if (confirm || !button || !root.current) return;
    trigger.current = null;
    if (document.activeElement !== document.body) return;
    const next = button.isConnected && !button.disabled ? button
      : root.current.querySelector<HTMLButtonElement>("button:not(:disabled)") ?? root.current.closest(".lab-card")?.querySelector<HTMLElement>("h2");
    next?.focus();
  }, [confirm]);
  return (
    <div ref={root} className="lab-past" hidden={shown.length === 0}>
      <h3>Earlier sessions</h3>
      <ul>
        {shown.map((s) => {
          const deleting = lab.deleting === s.id;
          const status = s.analysed ? "Results" : "Analyse";
          const details = <>
            <span className="lab-session-name">
              <span>{title(s)}</span>
              <span className="lab-note">{formatWhen(s.startedAt, Date.now())} · <span className="lab-duration">{duration(s)}</span></span>
              {s.incomplete && <span className="lab-note">This recording is incomplete, so it can&apos;t be read.</span>}
            </span>
            {deleting ? <span role="status">Deleting…</span> : !s.incomplete && (
              <span className="lab-session-action">{status}<ChevronRight size={14} aria-hidden="true" /></span>
            )}
          </>;
          return (
            <li key={s.id}>
              {s.incomplete ? (
                <span className="lab-past-row" data-incomplete="true" tabIndex={-1}>{details}</span>
              ) : (
                <button type="button" className="lab-past-row" disabled={blocked || deleting} onClick={() => void lab.showSession(s.id, false)}>{details}</button>
              )}
              <button type="button" className="sheet-close" aria-label={`Delete ${title(s)} from ${timestamp.format(s.startedAt)}, ${duration(s)}`} disabled={blocked || lab.deleting !== null}
                onClick={(event) => { trigger.current = event.currentTarget; setConfirm(s); }}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      {more > 0 ? <button type="button" className="link-button" onClick={showMore}>Show {more} more</button> : null}
      {confirm && <ConfirmDialog
        token={lab.token}
        title="Delete this recording?"
        lines={[`${title(confirm)} · ${timestamp.format(confirm.startedAt)} · ${duration(confirm)}`, "This permanently removes the recording, typed text and analysis from this computer. Proposed changes stay in keyloom."]}
        danger confirmLabel="Delete recording" onClose={() => setConfirm(null)} onConfirm={() => lab.remove(confirm.id)}
      />}
    </div>
  );
}
