import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReviewActivity, ReviewEvent, ReviewResponse } from "../../api/review.ts";
import { isReviewCurrent } from "../../api/review.ts";
import type { BoardDefinition } from "../../boards/schema.ts";
import type { Layout } from "../../layout/schema.ts";
import type { FixedItem, ReviewItem } from "../../validation/review-item.ts";
import { rollRepair, type RollRepair } from "../../validation/roll-repair.ts";
import { ApiError } from "../api.ts";
import * as api from "./api-review.ts";
import { type PageFailure, pageFailure } from "../shell/unexpected.ts";
import { type ReviewAction, type ReviewLoadProblem, type ReviewProblem, reviewLoadProblem, reviewProblemWords } from "./review-words.ts";

/** An error as the words functions read it: an ApiError's status and code, or a transport failure as status -1. */
export const asFailure = (error: unknown): { code: string | undefined; status: number; message: string } =>
  error instanceof ApiError ? error : { code: undefined, status: -1, message: error instanceof Error ? error.message : String(error) };

// The board review of the config on screen (D-340): read when the page opens, again whenever the head moves, and again on each `review`
// frame for this config. Results stay non-interactive until the current run finishes. Only explicit UI actions request runs here;
// the engine handles automatic refresh on connect, apply, import and changed inputs on connected configs.
export function useReview(token: string, layoutId: string, headRevisionId: string, lastEvent: ReviewEvent | null, live: boolean) {
  const [saved, setSaved] = useState<{ token: string; layoutId: string; headRevisionId: string; response: ReviewResponse } | null>(null);
  const response = saved?.token === token && saved.layoutId === layoutId ? saved.response : null;
  // Read errors and action errors stay on separate channels: a failed POST never sets readFailed or blocks recovery polling.
  const [readError, setReadError] = useState<{ view: ReviewProblem; load: { failure: PageFailure } & ReviewLoadProblem } | null>(null);
  const [actionError, setActionError] = useState<{ action: Exclude<ReviewAction, "load">; view: ReviewProblem; again: () => void } | null>(null);
  const [action, setAction] = useState<{ token: string; layoutId: string; serial: number; kind: Exclude<ReviewAction, "load"> } | null>(null);
  const busy = action?.token === token && action.layoutId === layoutId;
  // The fixed items of a review that arrived while the page was open, for the tick and the toast; once per review.
  const [justFixed, setJustFixed] = useState<{ reviewId: string; items: FixedItem[] } | null>(null);
  const seen = useRef<string | null>(null);
  const request = useRef(0);
  const incoming = lastEvent?.layoutId === layoutId ? lastEvent : null;
  const visibility = incoming && "change" in incoming ? incoming : null;
  const matchingEvent = visibility ? null : incoming;
  // Retain this config's last event when another board emits; foreign traffic cannot settle or release its read lock.
  const [observed, setObserved] = useState({ token, layoutId, event: matchingEvent, visibility });
  const sameScope = observed.token === token && observed.layoutId === layoutId;
  const event = matchingEvent ?? (sameScope ? observed.event : null);
  const changed = visibility ?? (sameScope ? observed.visibility : null);
  if (!sameScope || event !== observed.event || changed !== observed.visibility) setObserved({ token, layoutId, event, visibility: changed });
  const [settledEvent, setSettledEvent] = useState<ReviewEvent | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    const serial = ++request.current;
    setReadError(null);
    setActionError(null);
    try {
      const r = await api.fetchReview(token, layoutId, signal);
      if (signal?.aborted || serial !== request.current) return;
      setSaved({ token, layoutId, headRevisionId, response: r });
      setSettledEvent(event);
      setReadError(null);
      setActionError(null);
      const review = r.review;
      if (review !== null && r.headRevisionId === headRevisionId && isReviewCurrent(review, headRevisionId)) {
        // A review made while the page watched, with findings the change cleared: that's the satisfaction beat.
        if (seen.current !== null && seen.current !== review.id && review.fixed.length > 0) setJustFixed({ reviewId: review.id, items: review.fixed });
        seen.current = review.id;
      } else if (review !== null && seen.current === null) seen.current = review.id;
    } catch (error) {
      if (signal?.aborted || serial !== request.current) return;
      const kept = pageFailure(error, "The review couldn't be read.");
      const load = reviewLoadProblem(kept, asFailure(error).status);
      setActionError(null);
      setReadError({ view: { words: load.words, button: "Try again", next: "repeat" }, load: { failure: kept, ...load } });
    }
  }, [token, layoutId, headRevisionId, event]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const seenVisibility = useRef(changed);
  useEffect(() => {
    if (busy || seenVisibility.current === changed) return;
    seenVisibility.current = changed;
    if (changed) void load();
  }, [busy, changed, load]);

  const act = async (kind: Exclude<ReviewAction, "load">, run: () => Promise<ReviewResponse>): Promise<void> => {
    const serial = ++request.current;
    setActionError(null);
    setAction({ token, layoutId, serial, kind });
    try {
      const next = await run();
      if (serial !== request.current) return;
      setSaved({ token, layoutId, headRevisionId, response: next });
      setSettledEvent(event);
      setReadError(null);
      setActionError(null);
    } catch (error) {
      if (serial !== request.current) return;
      setActionError({ action: kind, view: reviewProblemWords(kind, asFailure(error)), again: () => void act(kind, run) });
    } finally {
      setAction((pending) => pending?.serial === serial ? null : pending);
    }
  };

  const review = response?.review ?? null;
  const refreshing = response === null || saved?.headRevisionId !== headRevisionId || event !== settledEvent || (busy && action?.kind === "run");
  useEffect(() => {
    if (busy || refreshing || readError !== null || (review?.ai.status !== "running" && review?.ai.status !== "pending")) return;
    const controller = new AbortController();
    const timer = setTimeout(() => void load(controller.signal), live ? 12_000 : 1_500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [busy, refreshing, readError, review, live, load]);
  const sameHead = response?.layoutId === layoutId && response.headRevisionId === headRevisionId;
  const stale = review !== null && (!sameHead || !isReviewCurrent(review, headRevisionId));
  const local = !refreshing && readError === null && sameHead && (!review || stale)
    && response.local?.revisionId === headRevisionId ? response.local : undefined;
  const activeError = readError ?? actionError;
  return {
    review,
    ...(local ? { local } : {}),
    ...(response?.typingEvidence ? { typingEvidence: response.typingEvidence } : {}),
    ...(response?.ergonomics ? { ergonomics: response.ergonomics } : {}),
    activities: response?.workloadActivities ?? [],
    /** The revision or other inputs changed; old recommendations are withheld. */
    stale,
    loaded: response !== null,
    /** True when the review itself couldn't be read, so the last results are withheld. */
    readFailed: readError !== null,
    /** What failed, in words; null when nothing has. */
    problem: activeError?.view.words ?? null,
    /**
     * A failed read's failure and way (R9-06): `unexpected` gets `UnexpectedWayOut`, `gone` gets Restart keyloom alone, `retry` keeps
     * `problemAction`. Null for every other request.
     */
    loadProblem: readError?.load ?? null,
    /** The button for `problem`: Try again repeats the request that failed, Read the review again reads it afresh. */
    problemAction: readError !== null
      ? { label: readError.view.button, run: () => void load() }
      : actionError !== null
        ? { label: actionError.view.button, run: actionError.view.next === "repeat" ? actionError.again : () => void load() }
        : null,
    // A review event disables the old results before the GET can replace them, even when it reuses the same review row.
    busy: busy || refreshing,
    refreshing,
    justFixed: !stale && justFixed !== null && review !== null && justFixed.reviewId === review.id ? justFixed.items : [],
    clearJustFixed: () => setJustFixed(null),
    run: (force = false, activities?: ReviewActivity[]) => act("run", () => api.runReview(token, layoutId, force, activities)),
    /** Stops the activity tests and the look they belong to (R5-17); the engine removes their container. */
    stop: () => act("stop", () => api.stopReview(token, layoutId)),
    /** True while a Stop waits for the run to end. */
    stopping: busy && action?.kind === "stop",
    dismiss: (id: string) => act("dismiss", () => api.dismissItem(token, layoutId, id)),
    restore: (id: string) => act("restore", () => api.restoreItem(token, layoutId, id)),
    reload: () => void load(),
  };
}

export type Review = ReturnType<typeof useReview>;

export function useRollRepairs(board: BoardDefinition, layout: Layout, items: readonly ReviewItem[] | undefined, visible: boolean) {
  const repairs = useMemo(() => {
    let result: RollRepair[] | undefined;
    return () => result ??= items?.flatMap((item) => rollRepair(board, layout, item) ?? []) ?? [];
  }, [items, board, layout]);
  return visible ? repairs() : [];
}

export function reviewDisplay(r: Review) {
  const loading = r.readFailed || !r.loaded || r.refreshing || r.review?.ai.status === "pending" || r.review?.ai.status === "running";
  if (loading) return { loading, local: undefined, findings: undefined };
  const local = (r.review === null ? !r.stale : r.stale) ? r.local : undefined;
  return { loading, local, findings: local ?? (r.stale ? undefined : r.review ?? undefined) };
}
