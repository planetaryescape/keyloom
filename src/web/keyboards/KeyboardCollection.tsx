import { Download, Keyboard as KeyboardIcon, LoaderCircle, Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ConnectedBoard } from "../../api/detected-keyboards.ts";
import { CollectionResponseSchema, CollectionKeyboardSchema, type CollectionKeyboard } from "../../api/keyboards.ts";
import { LayoutExportDocumentSchema, SyncStatusResponseSchema, type BoardChoice } from "../../api/http.ts";
import { isGone, request, failure } from "../api-write.ts";
import { Silhouette } from "../keyboard/Silhouette.tsx";
import { FailureNote, RetryOrRestart } from "../shell/UnexpectedWayOut.tsx";
import { type PageFailure, failsAgain, pageFailure } from "../shell/unexpected.ts";
import { ADVANCED_KEY, readStored } from "../shell/storage.ts";
import { CONTRIBUTION_GUIDE } from "./search-words.ts";
import "./collection.css";


const CONTRIBUTION_FILE = "keyloom-board-contribution.zip";

function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ExportByCode({ token }: { token: string }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<PageFailure | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const download = async () => {
    if (pending.current) return;
    const key = code.trim().toUpperCase();
    if (!/^[0-9A-Z]{12}$/.test(key)) {
      setProblem({ message: "Enter the 12 letters and numbers shown in keyboard setup." });
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setProblem(null);
    setBusy(true);
    try {
      const layout = await request("GET", `/api/builds/${key}/layout`, token, LayoutExportDocumentSchema, controller.signal);
      if (controller.signal.aborted) return;
      downloadFile(new Blob([JSON.stringify(layout, null, 2)], { type: "application/json" }), `keyloom-${key}.json`);
    } catch (error) {
      if (!controller.signal.aborted) setProblem(pageFailure(error, "Couldn't download this layout. Try again."));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return (
    <details className="collection-export">
      <summary>Export by code</summary>
      <p>Enter the code from keyboard setup on the other computer. You’ll get the exact layout you built here.</p>
      <form onSubmit={(event) => { event.preventDefault(); void download(); }}>
        <input aria-label="Build code" placeholder="Build code" autoComplete="off" spellCheck={false} value={code} disabled={busy} onChange={(event) => { setCode(event.target.value); setProblem(null); }} />
        <button type="submit" className="sheet-action" disabled={busy || failsAgain(problem)}><Download size={14} aria-hidden="true" />Download layout</button>
      </form>
      {problem ? <FailureNote token={token} failure={problem} className="collection-export-error" primary={failsAgain(problem)} /> : null}
    </details>
  );
}

export function KeyboardCollection({ token, choices, connectedBoards, active, onChanged, onClose, onAdd, onSetUp, onReviewSetup, initiallyRemoved = false }: {
  connectedBoards: readonly ConnectedBoard[];
  token: string; choices: readonly BoardChoice[]; active: string | null; onChanged: (layoutId?: string) => void; onClose: () => void; onAdd: () => void;
  /** Opens the setup card of a keyboard with no config, such as one added and left with Later (R8-06). */
  onReviewSetup?: (id: string) => void;
  onSetUp?: ((board: { id: string; name: string }) => void) | undefined;
  initiallyRemoved?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<CollectionKeyboard[] | null>(null);
  const [query, setQuery] = useState("");
  // Board IDs are plumbing: they show only in Advanced view (D-671).
  const [advanced] = useState(() => readStored(ADVANCED_KEY) === "1");
  const [removed, setRemoved] = useState(initiallyRemoved);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // A problem carries its Try again: the action that failed, not a reload of the list (R3-23). One no screen planned for keeps its code,
  // for Restart keyloom (R8-03).
  const [problem, setProblemState] = useState<{ text: string; retry: () => void; failure: PageFailure } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (note && document.activeElement === document.body) message.current?.focus();
  }, [note]);
  // A restored keyboard stays paused until the person resumes it (restoreKeyboard): the note offers that here (R4-13).
  // Kept with the note it belongs to, so a later note (a download) doesn't carry the button.
  const [resumable, setResumable] = useState<{ keyboard: CollectionKeyboard; note: string } | null>(null);
  const load = useCallback(async (signal?: AbortSignal) => {
    const result = await request("GET", "/api/keyboards/collection", token, CollectionResponseSchema, signal);
    if (!signal?.aborted) setItems(result.keyboards);
  }, [token]);
  const reload = useCallback(() => {
    setProblemState(null);
    void load().catch((error) => {
      const failure = pageFailure(error, "Couldn't load keyboards.");
      setProblemState({ text: failure.message, retry: reload, failure });
    });
  }, [load]);
  // The screen's own words, with the error's code beside them to pick the buttons.
  const setProblem = (text: string | null, retry: () => void = reload, error?: unknown) => setProblemState(text === null ? null : { text, retry, failure: { ...pageFailure(error, text), message: text } });
  useEffect(() => {
    dialog.current?.showModal();
    const abort = new AbortController();
    void load(abort.signal).catch((error) => { if (!abort.signal.aborted) setProblem(error instanceof Error ? error.message : "Couldn't load keyboards.", reload, error); });
    return () => abort.abort();
    // setProblem is rebuilt each render; the load is what this effect follows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);
  const resume = async (keyboard: CollectionKeyboard) => {
    setBusy(keyboard.boardId); setProblem(null);
    try {
      await request("POST", "/api/sync/pause", token, SyncStatusResponseSchema, undefined, { boardId: keyboard.boardId, paused: false });
      setResumable(null);
      setNote(`${keyboard.name} restored, and syncing is on again.`);
    } catch (error) { setProblem(error instanceof Error ? error.message : "Couldn't resume syncing.", () => void resume(keyboard), error); }
    finally { setBusy(null); }
  };
  const change = async (keyboard: CollectionKeyboard, action: "remove" | "restore") => {
    setBusy(keyboard.boardId); setProblem(null); setNote(null); setResumable(null);
    try {
      const result = await request("POST", `/api/keyboards/${action}`, token, CollectionKeyboardSchema, undefined, { board: keyboard.boardId });
      setItems((current) => current?.map((item) => item.boardId === result.boardId ? result : item) ?? [result]);
      setConfirm(null);
      if (action === "restore") setRemoved(false);
      const said = action === "remove" ? `${keyboard.name} removed. Configs and history are kept under Removed.` : `${keyboard.name} restored. Syncing stays paused until you resume it.`;
      setNote(said);
      if (action === "restore") setResumable({ keyboard: result, note: said });
      onChanged();
      try { await load(); }
      // The buttons beside it say the way on, so the words don't promise a Try again that an unexpected failure doesn't offer (R8-03).
      catch (error) { setProblem("The keyboard was updated, but the list couldn't be read again.", reload, error); }
    } catch (error) {
      // A keyboard keyloom no longer has (`not_found`) fails the same way on a repeat, so Try again reads the list as it is now (D-534).
      setProblem(error instanceof Error ? error.message : "That didn't work.", isGone(error) ? reload : () => void change(keyboard, action), error);
    }
    finally { setBusy(null); }
  };
  const download = async (keyboard: CollectionKeyboard) => {
    setBusy(keyboard.boardId); setProblem(null); setNote(null);
    try {
      const response = await fetch("/api/keyboards/contribute", { method: "POST", headers: { "x-keyloom-token": token, "content-type": "application/json" }, body: JSON.stringify({ board: keyboard.boardId }) });
      if (!response.ok) throw await failure(response);
      downloadFile(await response.blob(), CONTRIBUTION_FILE);
      // The desktop app saves it to Downloads and shows it in Finder (desktop/tauri/src-tauri/src/external.rs), so the name finds it.
      setNote(`Open ${CONTRIBUTION_FILE} and follow the instructions in CONTRIBUTION.md to submit the design on GitHub. Keyloom uploaded nothing.`);
    } catch (error) { setProblem(error instanceof Error ? error.message : "Could not prepare the keyboard design for download.", () => void download(keyboard), error); }
    finally { setBusy(null); }
  };
  const connected = new Set(connectedBoards.map(board => board.id));
  const matches = (items ?? []).filter((k) => (k.removedAt !== null) === removed && `${k.name} ${k.boardId}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(connected.has(b.boardId)) - Number(connected.has(a.boardId)));
  return <dialog ref={dialog} className="keyboard-collection" aria-labelledby="keyboard-collection-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <header className="collection-head"><div><h2 id="keyboard-collection-title">Your keyboards</h2><p>Switch, restore or stop managing a keyboard.</p></div><button className="sheet-close" type="button" aria-label="Close keyboards" onClick={onClose}><X size={16} /></button></header>
    <div className="collection-tools">
      <label className="keyboard-picker-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Find in your keyboards" placeholder="Name or maker" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="collection-tabs" role="group" aria-label="Keyboard collection">
        <button type="button" aria-pressed={!removed} onClick={() => { setRemoved(false); setConfirm(null); }}>In setup ({items?.filter((k) => k.removedAt === null).length ?? 0})</button>
        <button type="button" aria-pressed={removed} onClick={() => { setRemoved(true); setConfirm(null); }}>Removed ({items?.filter((k) => k.removedAt !== null).length ?? 0})</button>
      </div>
    </div>
    {problem ? <CollectionProblem token={token} problem={problem} busy={busy !== null} /> : null}
    {note ? <p role="status" className="collection-message" ref={message} tabIndex={-1}>{note}{resumable === null || resumable.note !== note ? null : <button type="button" className="sheet-action" disabled={busy !== null} onClick={() => void resume(resumable.keyboard)}>Resume syncing</button>}</p> : null}
    <div className="collection-list">
      {items === null && !problem ? <p><LoaderCircle size={16} className="spin" /> Loading your keyboards…</p> : null}
      {items !== null && matches.length === 0 ? <p className="collection-empty">{query ? "No keyboards match your search." : removed ? "No removed keyboards. Removed keyboards stay here with their configs and history." : "No keyboards in your setup yet. Add one below, or restore one from Removed."}</p> : null}
      {matches.map((keyboard) => {
        const choice = choices.find((c) => c.id === keyboard.boardId);
        const wayIn = rowWayIn(keyboard, onSetUp !== undefined);
        const layoutId = keyboard.layoutId;
        return <section className="collection-keyboard" key={keyboard.boardId} aria-label={keyboard.name}>
          <div className="collection-identity">{choice?.keys ? <Silhouette keys={choice.keys} display={choice.display} width={42} height={24} /> : <KeyboardIcon size={24} aria-hidden="true" />}<div><h3>{keyboard.name}</h3><p>{keyboard.configCount} config{keyboard.configCount === 1 ? "" : "s"}{connected.has(keyboard.boardId) ? " · Connected via USB" : ""}{keyboard.boardId === active ? " · Viewing" : ""}</p>{advanced ? <small>{keyboard.boardId}</small> : null}</div></div>
          <div className="collection-actions">
            {removed ? <button type="button" className="sheet-action" disabled={busy !== null} onClick={() => void change(keyboard, "restore")}>Restore {keyboard.name}</button> : <>
              {wayIn === "open" ? <button type="button" className="sheet-action" onClick={() => { onChanged(keyboard.layoutId ?? undefined); onClose(); }}>Open</button>
                : wayIn === "set_up" ? <button type="button" className="sheet-action" onClick={() => onSetUp?.({ id: keyboard.boardId, name: keyboard.name })}><Plus size={13} aria-hidden="true" />Set up</button> : null}
              {onReviewSetup && layoutId !== null ? <button type="button" className="sheet-action" disabled={busy !== null} onClick={() => onReviewSetup(layoutId)}>Review setup</button> : null}
              <button type="button" className="sheet-action" disabled={busy !== null} onClick={() => setConfirm(keyboard.boardId)}>Remove from setup…</button>
            </>}
          </div>
          {keyboard.builtIn === true ? null : (
            <details className="onboarding-contribution">
              <summary>Contribute this design so other people can choose {keyboard.name} in Keyloom</summary>
              <p>The ZIP includes the keyboard design, key positions and instructions. It excludes your personal layouts. Keyloom uploads nothing.</p>
              <div className="collection-actions">
                <button type="button" className="sheet-action" disabled={busy !== null} onClick={() => void download(keyboard)}><Download size={13} aria-hidden="true" />Download design (ZIP)</button>
                <a href={CONTRIBUTION_GUIDE} target="_blank" rel="noopener">How to submit the design on GitHub</a>
              </div>
            </details>
          )}
          {confirm === keyboard.boardId ? <div className="collection-confirm"><p>Remove {keyboard.name} from your setup? Automatic syncing stops. Every config and its history stays recoverable under Removed. This does not change the keyboard's firmware or disable running software remapping.</p><div><button type="button" className="sheet-action" disabled={busy !== null} onClick={() => setConfirm(null)}>Cancel</button><button type="button" className="bar-apply" disabled={busy !== null} onClick={() => void change(keyboard, "remove")}>Remove keyboard</button></div></div> : null}
        </section>;
      })}
    </div>
    <ExportByCode token={token} />
    <footer className="collection-foot"><button className="bar-apply" type="button" onClick={onAdd}><Plus size={14} aria-hidden="true" />Add keyboard</button></footer>
  </dialog>;
}

/**
 * How a keyboard in setup is opened: its config, or with no config (one added and left with Later) its setup card, where a config is put
 * on it, imported or started (R8-06). Null only where the caller can't open a setup card.
 */
export function rowWayIn(keyboard: Pick<CollectionKeyboard, "layoutId" | "configCount">, canSetUp: boolean): "open" | "set_up" | null {
  if (keyboard.layoutId !== null) return "open";
  return keyboard.configCount === 0 && canSetUp ? "set_up" : null;
}

/**
 * A failed read or action with its way on: Try again, which does the failed thing again. A failure no screen planned for gets Restart
 * keyloom in its place, with Try again only for an exception, which can pass on a second try (R8-03, D-534).
 */
export function CollectionProblem({ token, problem, busy }: { token: string; problem: { text: string; retry: () => void; failure: PageFailure }; busy: boolean }) {
  return (
    <p role="alert" className="collection-message">
      {problem.text}
      <RetryOrRestart token={token} failure={problem.failure} onRetry={problem.retry} retryDisabled={busy} className="sheet-action" />
    </p>
  );
}
