import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LabPassage, LabReadout, LabSession } from "../../api/lab.ts";
import { ApiError } from "../api.ts";
import * as api from "./api-lab.ts";
import { labCancelCode, labProblemCode } from "./lab-words.ts";

// The typing lab's moments (24#key-moments, D-314): choosing a passage, listening while BK types, reading the recording back, and the
// read-out, with one finding open or one fix being tried. One recording at a time; closing while listening cancels it, saving nothing.
export type LabPhase =
  | { kind: "start" }
  | { kind: "listening"; passage: LabPassage; startedAt: number }
  | { kind: "reading" }
  | { kind: "readout"; session: LabSession; readout: LabReadout; open: string | null; trying: number | null };

export function labPreview(phase: LabPhase) {
  if (phase.kind !== "readout" || phase.trying === null) return null;
  const proposal = phase.readout.suggestions[phase.trying]?.proposal;
  return proposal?.status === "proposed" ? proposal : null;
}

const lostReply = (error: unknown) => !(error instanceof ApiError)
  || error.status === 0 || error.status < 300 || (error.generic && error.status >= 500);

const discardFailure = (error: unknown) => ({
  message: error instanceof Error ? error.message : "The server did not answer.",
  code: labCancelCode(error),
});

export function useLab(token: string, layoutRef: string, open: boolean) {
  const [phase, setPhase] = useState<LabPhase>({ kind: "start" });
  const [passages, setPassages] = useState<LabPassage[]>([]);
  const [canRecord, setCanRecord] = useState<{ ok: boolean; why: string | null } | null>(null);
  const [sessions, setSessions] = useState<LabSession[]>([]);
  const removedDuringLoad = useRef<Set<string> | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The server's code for the problem, which puts its fix beside it (R1-19), and whether the lab's own lists failed to load.
  const [problemCode, setProblemCode] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loads, setLoads] = useState(0);
  // The saved session whose read-out failed, so Read it again reads that one (R6-02).
  const [failedRead, setFailedRead] = useState<string | null>(null);
  const listening = useRef(false);
  const cancelling = useRef(false);
  const starting = useRef<{ abandoned: boolean } | null>(null);
  const [startPending, setStartPending] = useState(false);
  const [discardPending, setDiscardPending] = useState(false);
  const [discardProblem, setDiscardProblem] = useState<{ message: string; code: string } | null>(null);
  // What was last asked for, so Try again after a refusal (an Input Monitoring prompt, a busy keyboard) starts the same passage.
  const lastChoice = useRef<{ passageId?: string; text?: string }>({});

  const refreshSessions = useCallback(async (signal?: AbortSignal) => {
    const removed = new Set<string>();
    removedDuringLoad.current = removed;
    try {
      const next = await api.fetchSessions(token, layoutRef, signal);
      if (removedDuringLoad.current === removed && !signal?.aborted) setSessions(next.filter((s) => !removed.has(s.id)));
    } catch (error) {
      if (removedDuringLoad.current === removed && !signal?.aborted) throw error;
    } finally {
      if (removedDuringLoad.current === removed) removedDuringLoad.current = null;
    }
  }, [token, layoutRef]);

  const cancel = useCallback(async () => {
    if (cancelling.current) return;
    cancelling.current = true;
    listening.current = false;
    setDiscardPending(true);
    setFailedRead(null);
    setPhase({ kind: "start" });
    try {
      await api.cancelRecording(token);
      setDiscardProblem(null);
      setProblem(null);
      setProblemCode(null);
      setLoadFailed(false);
    } catch (error) {
      setDiscardProblem(discardFailure(error));
    } finally {
      cancelling.current = false;
      setDiscardPending(false);
    }
  }, [token]);

  useLayoutEffect(() => {
    setCanRecord(null);
    if (!open) return;
    return () => {
      if (starting.current !== null) starting.current.abandoned = true;
      if (listening.current) void cancel();
    };
  }, [open, token, layoutRef, cancel]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setCanRecord(null);
    setProblem(null);
    setProblemCode(null);
    setLoadFailed(false);
    // A failed read says so with Try again, instead of a lab with nothing to choose (R1-28).
    const failed = (error: unknown) => {
      if (controller.signal.aborted) return;
      setLoadFailed(true);
      // The code picks the button: Restart keyloom for an answer that fails the same way again (R7-01), Try again otherwise.
      setProblemCode(error instanceof ApiError ? (error.code ?? null) : null);
      setProblem(error instanceof Error ? `keyloom couldn't load the typing lab. ${error.message}` : "keyloom couldn't load the typing lab.");
    };
    void api.fetchPassages(token, layoutRef, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      setPassages(r.passages);
      setCanRecord({ ok: r.canRecord, why: r.why });
    }, failed);
    void refreshSessions(controller.signal).catch(failed);
    return () => controller.abort();
  }, [token, layoutRef, open, loads, refreshSessions]);

  // A later action's own failure replaces a failed list load's, so its code picks the button, not the load's Try again (#313 review).
  const say = (error: unknown) => {
    setFailedRead(null);
    setLoadFailed(false);
    setProblem(error instanceof ApiError || error instanceof Error ? error.message : "That didn't work.");
    // Keeps whether a not_found is keyloom's catch-all, which names no session (R10-07).
    setProblemCode(labProblemCode(error));
  };

  const start = useCallback(async (choice: { passageId?: string; text?: string }) => {
    if (!open || canRecord?.ok !== true || starting.current !== null || listening.current || cancelling.current || discardProblem !== null) return;
    const attempt = { abandoned: false };
    const abandon = () => { attempt.abandoned = true; };
    window.addEventListener("blur", abandon);
    starting.current = attempt;
    setStartPending(true);
    lastChoice.current = choice;
    setProblem(null);
    setProblemCode(null);
    setLoadFailed(false);
    setFailedRead(null);
    try {
      const r = await api.startRecording(token, layoutRef, choice);
      if (attempt.abandoned || document.hidden) {
        await cancel();
        return;
      }
      listening.current = true;
      setPhase({ kind: "listening", passage: r.recording.passage, startedAt: r.recording.startedAt });
    } catch (error) {
      if (lostReply(error)) setDiscardProblem(discardFailure(error));
      else if (!attempt.abandoned) say(error);
    } finally {
      window.removeEventListener("blur", abandon);
      if (starting.current === attempt) {
        starting.current = null;
        setStartPending(false);
      }
    }
  }, [open, canRecord, discardProblem, token, layoutRef, cancel]);

  const showSession = useCallback(async (id: string, run: boolean) => {
    if (listening.current || starting.current || cancelling.current) return;
    setPhase({ kind: "reading" });
    setProblem(null);
    setProblemCode(null);
    setLoadFailed(false);
    setFailedRead(null);
    try {
      const r = run ? await api.analyse(token, id) : await api.fetchReadout(token, id);
      const readout = r.readout ?? (await api.analyse(token, id)).readout;
      if (readout === null) throw new Error("This recording has no read-out yet.");
      setPhase({ kind: "readout", session: r.session, readout, open: null, trying: null });
    } catch (error) {
      say(error);
      setFailedRead(id);
      setPhase({ kind: "start" });
    } finally {
      // An incomplete capture is saved even when analysis is refused.
      void refreshSessions().catch(() => {});
    }
  }, [token, refreshSessions]);

  const stop = useCallback(async (typed: string) => {
    if (phase.kind !== "listening" || !listening.current) return;
    listening.current = false;
    setPhase({ kind: "reading" });
    try {
      const session = await api.stopRecording(token, typed);
      await showSession(session.id, true);
    } catch (error) {
      if (lostReply(error)) setDiscardProblem(discardFailure(error));
      else say(error);
      setPhase({ kind: "start" });
    }
  }, [phase, token, showSession]);

  // A session leaves the list only once the server has deleted it; a failed delete keeps the row and says why (R3-23).
  const remove = useCallback(async (id: string) => {
    if (deleting !== null) return;
    setDeleting(id);
    try {
      await api.deleteSession(token, id);
      removedDuringLoad.current?.add(id);
      setSessions((list) => list.filter((s) => s.id !== id));
      setFailedRead((current) => current === id ? null : current);
    } catch (error) {
      say(error);
    } finally {
      setDeleting(null);
    }
  }, [token, deleting]);

  const openFinding = (id: string | null) => setPhase((p) => (p.kind === "readout" ? { ...p, open: id, trying: null } : p));
  const tryFix = (index: number | null) => setPhase((p) => (p.kind === "readout" ? { ...p, trying: index } : p));

  return {
    token, phase, passages, canRecord, sessions, problem: discardProblem?.message ?? problem, problemCode: discardProblem?.code ?? problemCode,
    loadFailed: discardProblem === null && loadFailed, startPending, discardPending, reload: () => setLoads((n) => n + 1), start, retry: () => start(lastChoice.current),
    stop, cancel, showSession, remove, deleting, openFinding, tryFix, again: () => setPhase({ kind: "start" }),
    readAgain: failedRead === null || failedRead === deleting ? null : () => void showSession(failedRead, true),
  };
}

export type Lab = ReturnType<typeof useLab>;
