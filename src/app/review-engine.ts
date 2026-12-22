// The board review's triggers (D-340, D-474, D-475). Every tick checks saved input freshness; device observations also invalidate immediately.
// A revision can be analyzed again after a genuine reconnect or changed inputs. Stable polling reuses only the current snapshot.
//   - connect: the config on a board's keyboard when it connects, reconnects, or its observed firmware identity changes;
//   - apply / import: a head made since the engine started, once the quiet time has passed with no further change.
// A config that was not touched and whose keyboard is away is left alone; `POST /review/run` and `keyloom review --run` cover it.
import { findLayoutRow, findRevision, listLayoutRows } from "../persistence/layouts.ts";
import { waitingForCopy } from "./review-read.ts";
import { failOrphanedRuns, findReviewOfRevision, invalidateReview, latestReview, reviewDevice, saveReviewDevice } from "../persistence/reviews.ts";
import { transact } from "../persistence/transaction.ts";
import { reviewFreshness } from "./review-freshness.ts";
import type { App } from "./context.ts";
import type { ReviewActivity } from "../layout/review-workload.ts";
import { ReviewStopped, saveReviewActivities } from "./review-workloads.ts";
import {
  type BoardReview, type ReviewAiDeps, type ReviewEvent, type ReviewTrigger, type ReviewView, createReview, dismissReviewItem, restoreReviewItem, runReviewAi, showReview,
} from "./review.ts";
import type { BoardSyncView } from "./sync-engine.ts";

export type ReviewOptions = {
  /** How long after the last change a review starts (default 3 s, the sync engine's quiet time). */
  quietMs?: number;
  /** How often it looks at the database (default 1 s). */
  tickMs?: number;
  now?: () => number;
};

/** What the engine needs of the sync engine: to be told when a board's state changes. */
export interface BoardWatcher {
  subscribe(listener: (boards: BoardSyncView[]) => void): () => void;
}

const STOP_WAIT_MS = 5000;

export class ReviewEngine {
  private readonly quietMs: number;
  private readonly tickMs: number;
  private readonly idleTickMs: number;
  private readonly now: () => number;
  private readonly listeners = new Set<(event: ReviewEvent) => void>();
  private connected = new Set<string>();
  private observedDevices = false;
  private readonly freshConnections = new Set<string>();
  private readonly controllers = new Map<string, AbortController>();
  private readonly active = new Map<string, { reviewId: string; done: Promise<BoardReview> }>();
  private unwatch: (() => void) | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private chain: Promise<unknown> = Promise.resolve();
  private startedAt = Number.POSITIVE_INFINITY;
  private stopping = false;
  private started = false;
  private failure: string | undefined;
  private lastTickStamp = "";
  private nextQuietAt: number | null = null;
  private readonly running = new Set<Promise<unknown>>();
  private readonly abort = new AbortController();

  constructor(private readonly app: App, private readonly deps: ReviewAiDeps, opts: ReviewOptions = {}) {
    this.quietMs = opts.quietMs ?? 3000;
    this.tickMs = opts.tickMs ?? 1000;
    this.idleTickMs = opts.tickMs ?? Math.max(this.tickMs, 5000);
    this.now = opts.now ?? Date.now;
  }

  /** Follows the sync engine's boards for the connect trigger, and starts ticking. `watch` is subscribed before the sync engine starts, so its first view is seen. */
  start(watch?: BoardWatcher): void {
    if (this.started) return;
    this.started = true;
    this.startedAt = this.now();
    // A run that was going when the last process died will never finish; saying so ends the screen's waiting.
    failOrphanedRuns(this.app.db, "keyloom was closed while it was looking. It will look again after your next change.");
    this.unwatch = watch?.subscribe((boards) => {
      const baseline = !this.observedDevices;
      this.observedDevices = true;
      const next = new Set(boards.filter((b) => b.state.kind !== "not_connected").map((b) => b.layoutId));
      for (const board of boards) {
        const id = board.layoutId;
        const stored = reviewDevice(this.app.db, id);
        const newConnection = !baseline && !this.connected.has(id);
        const changed = next.has(id) && (newConnection || (stored !== undefined && (!stored.connected || (stored.identity ?? undefined) !== board.reviewDeviceKey)));
        const disconnected = stored?.connected === true && !next.has(id);
        if (changed || disconnected) {
          if (changed) this.freshConnections.add(id);
          else this.freshConnections.delete(id);
          this.invalidate(id, disconnected ? "The keyboard disconnected. Recommendations will be reanalyzed when it reconnects."
            : "The keyboard connected or its observed firmware changed. A fresh analysis is required.");
        }
        saveReviewDevice(this.app.db, id, board.reviewDeviceKey, next.has(id));
      }
      for (const id of this.connected) if (!boards.some((board) => board.layoutId === id)) {
        this.freshConnections.delete(id);
        this.invalidate(id, "The keyboard or its active config changed. Run a fresh review.");
        // A removed/deleted config may no longer have a parent row to reference.
        if (findLayoutRow(this.app.db, id)) saveReviewDevice(this.app.db, id, reviewDevice(this.app.db, id)?.identity ?? undefined, false);
      }
      this.connected = next;
      this.lastTickStamp = "";
      void this.tick();
    });
    this.schedule();
  }

  /** Stops ticking and ends a model call in flight; the review it was making is left `failed`. */
  async stop(): Promise<void> {
    this.stopping = true;
    clearTimeout(this.timer);
    this.unwatch?.();
    this.abort.abort();
    await Promise.allSettled([...this.running, this.chain]);
  }

  subscribe(listener: (event: ReviewEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private readonly emit = (event: ReviewEvent): void => {
    for (const l of this.listeners) l(event);
  };

  private invalidate(layoutId: string, reason: string): void {
    this.controllers.get(layoutId)?.abort();
    const review = latestReview(this.app.db, layoutId);
    if (!review) return;
    transact(this.app.db, () => invalidateReview(this.app.db, review.id, reason));
    this.emit({ type: "review", layoutId, revisionId: review.revisionId, reviewId: review.id, aiStatus: "failed" });
  }

  private dbStamp(): string {
    const changes = (this.app.db.query("SELECT total_changes() AS n").get() as { n: number } | null)?.n ?? 0;
    const version = (this.app.db.query("PRAGMA data_version").get() as { data_version: number } | null)?.data_version ?? 0;
    return `${changes}:${version}:${this.connected.size}`;
  }

  private schedule(): void {
    if (this.stopping) return;
    clearTimeout(this.timer);
    const delay = this.freshConnections.size > 0
      ? this.tickMs
      : this.nextQuietAt !== null
        ? Math.min(Math.max(this.tickMs, this.nextQuietAt - this.now() + 25), this.idleTickMs)
        : this.idleTickMs;
    this.timer = setTimeout(() => void this.tick().finally(() => this.schedule()), delay);
  }

  tick(): Promise<void> {
    const next = this.chain.then(async () => {
      if (this.stopping) return;
      try {
        const stamp = this.dbStamp();
        const quietReached = this.nextQuietAt !== null && this.now() >= this.nextQuietAt;
        if (this.freshConnections.size === 0 && !quietReached && stamp === this.lastTickStamp) return;
        let earliestQuiet: number | null = null;
        for (const layout of listLayoutRows(this.app.db)) {
          if (this.stopping) return;
          const previous = latestReview(this.app.db, layout.id);
          if (previous && previous.invalidatedReason === null) {
            const freshness = reviewFreshness(this.app, previous);
            if (!freshness.current) this.invalidate(layout.id, freshness.reason ?? "Review inputs changed.");
          }
          if (layout.archivedAt === null) {
            const quietAt = layout.updatedAt + this.quietMs;
            if (quietAt > this.now() && (earliestQuiet === null || quietAt < earliestQuiet)) earliestQuiet = quietAt;
          }
          const trigger = this.triggerFor(layout);
          if (trigger === undefined) continue;
          const force = this.freshConnections.delete(layout.id);
          const { done } = this.review(layout.id, trigger, { force });
          await done;
        }
        this.nextQuietAt = earliestQuiet;
        this.lastTickStamp = this.dbStamp();
        this.failure = undefined;
      } catch (err) {
        const text = err instanceof Error ? err.message : String(err);
        if (text !== this.failure) console.error(`keyloom: board review could not run: ${text}`);
        this.failure = text;
      }
    });
    this.chain = next.catch(() => undefined);
    return next;
  }

  private triggerFor(layout: ReturnType<typeof listLayoutRows>[number]): ReviewTrigger | undefined {
    if (layout.archivedAt !== null) return undefined;
    const existing = findReviewOfRevision(this.app.db, layout.id, layout.headRevisionId);
    if (existing && !this.freshConnections.has(layout.id)) {
      if (reviewFreshness(this.app, existing).current) return undefined;
      // A connected active config refreshes outdated checks, including after an upgrade. An absent board waits for a trigger.
      if (!this.connected.has(layout.id) && existing.invalidatedReason !== null) return undefined;
    }
    // Wait for the change to settle: a run of Applies is one review, of the last of them.
    if (this.now() - layout.updatedAt < this.quietMs) return undefined;
    // A head made since the server started was caused by the change, even when the keyboard is connected; "connect" is for a head that
    // was already there when the keyboard appeared.
    const saved = findRevision(this.app.db, layout.id, layout.headRevisionId);
    const head = saved?.revision;
    if (saved && waitingForCopy(this.app, saved.revision, saved.layout)) return undefined;
    if (head !== undefined && head.createdAt >= this.startedAt) return head.origin === "import" ? "import" : "apply";
    return this.connected.has(layout.id) ? "connect" : undefined;
  }

  // --- what the routes and the CLI call -----------------------------------------------------

  show(ref: string): ReviewView {
    return showReview(this.app, ref);
  }

  /**
   * The current snapshot's checks, returned as soon as stored; `done` settles when the agent's part has too. Changed inputs revoke
   * the old review first. An unchanged finished snapshot is reused unless `force` requests another look.
   * Supplying `activities` saves that profile ([] disables tests) and forces a rerun even when unchanged; omitting it keeps the profile.
   */
  review(ref: string, trigger: ReviewTrigger, opts: { force?: boolean; activities?: ReviewActivity[]; signal?: AbortSignal } = {}): { review: BoardReview; done: Promise<BoardReview> } {
    if (opts.activities !== undefined) saveReviewActivities(this.app, ref, opts.activities);
    const force = opts.force === true || opts.activities !== undefined;
    const hooks = { emit: this.emit, now: this.now };
    const { review } = createReview(this.app, ref, trigger, hooks);
    const active = this.active.get(review.layoutId);
    if (active?.reviewId === review.id && review.ai.status === "running" && !this.controllers.get(review.layoutId)?.signal.aborted) return { review, done: active.done };
    if (review.ai.status === "done" && !force) return { review, done: Promise.resolve(review) };
    this.controllers.get(review.layoutId)?.abort();
    const controller = new AbortController();
    this.controllers.set(review.layoutId, controller);
    const signal = AbortSignal.any([this.abort.signal, controller.signal, ...(opts.signal ? [opts.signal] : [])]);
    const done = runReviewAi(this.app, review.id, this.deps, { ...hooks, ...(force ? { force: true } : {}), signal });
    this.active.set(review.layoutId, { reviewId: review.id, done });
    this.running.add(done);
    void done.finally(() => {
      this.running.delete(done);
      if (this.controllers.get(review.layoutId) === controller) {
        this.controllers.delete(review.layoutId);
        this.active.delete(review.layoutId);
      }
    }).catch(() => undefined);
    return { review, done };
  }

  /**
   * Stops the run going on this config (R5-17): its activity tests, whose container the emulator removes when its signal aborts, and the
   * model's look. The review ends `failed`, saying the person stopped it. Resolves once the run has finished, so the answer shows that,
   * or after STOP_WAIT_MS while a container is still being removed: the server drops a request quiet for 10 s, and the page hears the
   * end from the `review` event anyway. With nothing running it is the review as it is.
   */
  async stopRun(ref: string): Promise<ReviewView> {
    const { layoutId } = this.show(ref);
    const active = this.active.get(layoutId);
    this.controllers.get(layoutId)?.abort(new ReviewStopped());
    if (active !== undefined) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([active.done.catch(() => undefined), new Promise((resolve) => { timer = setTimeout(resolve, STOP_WAIT_MS); })]);
      clearTimeout(timer);
    }
    return this.show(ref);
  }

  private visibilityChanged(view: ReviewView): ReviewView {
    this.emit({ type: "review", change: "visibility", layoutId: view.layoutId, revisionId: view.headRevisionId });
    return view;
  }

  dismiss(ref: string, itemId: string): ReviewView {
    return this.visibilityChanged(dismissReviewItem(this.app, ref, itemId, this.now));
  }

  restore(ref: string, itemId: string): ReviewView {
    return this.visibilityChanged(restoreReviewItem(this.app, ref, itemId));
  }
}
