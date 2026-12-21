// Reading a stored board review (D-340): the newest review of a config as the screen and the agent see it, and its markers written as
// words. It is its own file because the agent's ports read a review, and review.ts is the module that builds one and calls the ports.
import type { ReviewFinding, ReviewFindings, TypingComparison } from "../agent/ports.ts";
import { keyName } from "../boards/key-names.ts";
import { layerDisplayName } from "../layout/cap-words.ts";
import type { Slot } from "../layout/change.ts";
import type { ReviewActivity, ReviewWorkload } from "../layout/review-workload.ts";
import type { Layout } from "../layout/schema.ts";
import { type ChangeSetRow, findChangeSet, listChangeSets } from "../persistence/change-sets.ts";
import { findLayoutRow, type RevisionRow } from "../persistence/layouts.ts";
import { reviewActivities, reviewWorkload } from "../persistence/review-workloads.ts";
import {
   type AiStatus, type BoardReviewRow, type ReviewItemRow, type ReviewTrigger, dismissals, latestReview, listReviewItems, reviewBehavior,
} from "../persistence/reviews.ts";
import { type StaticErgonomics, analyseErgonomics } from "../validation/ergonomics.ts";
import { type FixedItem, type ReviewItem } from "../validation/review-item.ts";
import { layerTrapWords, reviewChecks, sortReviewItems } from "../validation/review-checks.ts";
import { rollRepair } from "../validation/roll-repair.ts";
import type { App } from "./context.ts";
import { NotFoundError } from "./errors.ts";
import { observedBaseCounts, typingFindings } from "./lab-read.ts";
import { getLayout, type LayoutView } from "./layouts.ts";
import { reviewFreshness } from "./review-freshness.ts";
import type { BehaviorEvidence } from "../layout/review-evidence.ts";
import { isReviewCurrent } from "../layout/review-evidence.ts";

export type BoardReview = {
  id: string;
  layoutId: string;
  revisionId: string;
  trigger: ReviewTrigger;
  checkedAt: number;
  checks: { status: "done"; summary: { layers: number; keys: number; combos: number } };
  ai: { status: AiStatus; reason: string | null; model: string | null; code: string | null };
  workload?: ReviewWorkload;
  freshness: { current: boolean; reason: string | null };
  behavior?: Array<BehaviorEvidence & { proposalId: string }>;
  /** Hidden items are in the list with `dismissedAt` set, so the screen can count them and offer them back. */
  items: ReviewItem[];
  /** What the previous review had that this revision no longer produces, each saying which review it was fixed since. */
  fixed: FixedItem[];
};

export type ReviewTypingEvidence = {
  sessions: number;
  analysed: number;
  recordedAt: number;
  misfires: number;
  errors: number;
  testedProposals: number;
  comparison?: TypingComparison;
};

export type ReviewView = {
  layoutId: string;
  /** The config's head now. The review is stale while its `revisionId` differs. */
  headRevisionId: string;
  /** The newest review of the config, or null when none has run. */
  review: BoardReview | null;
  local?: ReturnType<typeof reviewChecks> & { revisionId: string };
  workloadActivities?: ReviewActivity[];
  typingEvidence?: ReviewTypingEvidence;
  ergonomics?: StaticErgonomics;
};

export const itemOf = (row: ReviewItemRow, hidden: ReadonlyMap<string, number>): ReviewItem => ({ ...row, dismissedAt: hidden.get(row.id) ?? null });

export function toReview(app: App, row: BoardReviewRow): BoardReview {
  const hidden = dismissals(app.db, row.layoutId);
  const workload = reviewWorkload(app.db, row.id);
  const freshness = reviewFreshness(app, row);
  let layout: Layout | undefined;
  const read = (item: ReviewItemRow) => {
    const finding = itemOf(item, hidden);
    const layerId = item.layers[0];
    if (item.source !== "check" || item.code !== "layer_trap" || !layerId) return finding;
    layout ??= getLayout(app, row.layoutId, row.revisionId).document;
    return { ...finding, ...layerTrapWords(layout, layerId, item.keys) };
  };
  const rawItems = listReviewItems(app.db, row.id).filter((r) => freshness.current || r.source === "check").map(read);
  const review: BoardReview = {
    id: row.id, layoutId: row.layoutId, revisionId: row.revisionId, trigger: row.trigger, checkedAt: row.checkedAt,
    checks: { status: "done", summary: row.summary },
    ai: { status: row.ai.status, reason: row.ai.reason, model: row.ai.model, code: row.ai.code },
    freshness,
    items: [...sortReviewItems(rawItems.filter((item) => item.source === "check")), ...sortReviewItems(rawItems.filter((item) => item.source !== "check"))],
    fixed: row.fixed.flatMap((f) => (row.previousReviewId === null || (!freshness.current && f.source !== "check") ? [] : [{ ...itemOf(f, hidden), fixedSince: row.previousReviewId }])),
  };
  if (freshness.current) {
    review.behavior = reviewBehavior(app.db, row);
    if (workload) review.workload = workload;
  }
  return review;
}

export function waitingForCopy(app: App, revision: RevisionRow, document: Layout): boolean {
  return revision.origin === "import"
    && document.layers.every((layer) => layer.bindings.every((binding) => binding.kind === "none" || binding.kind === "transparent"))
    && listChangeSets(app.db, revision.layoutId, { status: "proposed" }).some((change) =>
      change.baseRevisionId === revision.id && change.proposalGroup !== null && change.conversationId === null);
}

export function showReview(app: App, ref: string): ReviewView {
  const layout = findLayoutRow(app.db, ref);
  if (!layout) throw new NotFoundError(`no layout "${ref}"`);
  const row = latestReview(app.db, layout.id);
  const activities = reviewActivities(app.db, layout.id);
  const review = row ? toReview(app, row) : null;
  const typing = typingFindings(app, layout.id);
  const typingEvidence: ReviewTypingEvidence | undefined = typing.latest === undefined ? undefined : {
    sessions: typing.sessions,
    analysed: typing.analysed,
    recordedAt: typing.latest.recordedAt,
    misfires: typing.latest.counts.misfireHold + typing.latest.counts.misfireTap,
    errors: typing.latest.counts.misfireHold + typing.latest.counts.misfireTap + typing.latest.counts.typo + typing.latest.counts.missed + typing.latest.counts.double,
    testedProposals: typing.latest.suggestions.filter((s) => s.changeSetId !== null).length,
    ...(typing.comparison === undefined ? {} : { comparison: typing.comparison }),
  };
  const head = getLayout(app, layout.id, layout.headRevisionId);
  const ergonomics = analyseErgonomics(head.board.definition, head.document, observedBaseCounts(app, layout.id)) ?? undefined;
  const result: ReviewView = { layoutId: layout.id, headRevisionId: layout.headRevisionId, review,
    ...(activities.length ? { workloadActivities: activities } : {}),
    ...(typingEvidence === undefined ? {} : { typingEvidence }),
    ...(ergonomics === undefined ? {} : { ergonomics }) };
  if (!isReviewCurrent(review, layout.headRevisionId)) {
    if (waitingForCopy(app, head.revision, head.document)) return result;
    const { summary, items } = reviewChecks(head.board.definition, head.document);
    const hidden = dismissals(app.db, layout.id);
    result.local = { revisionId: head.revision.id, summary, items: items.map((item) => itemOf(item, hidden)) };
  }
  return result;
}

export function rollRepairs(app: App, view: LayoutView, findingId?: string) {
  const { local, review, headRevisionId } = showReview(app, view.layout.id);
  if (view.revision.id !== headRevisionId || review?.ai.status === "pending" || review?.ai.status === "running") return [];
  const findings = local ?? (isReviewCurrent(review, headRevisionId) ? review : null);
  return (findings?.items ?? []).flatMap((item) => {
    if (findingId !== undefined && item.id !== findingId) return [];
    const fix = rollRepair(view.board.definition, view.document, item);
    return fix ? [fix] : [];
  });
}

export function reviewKeyName(view: LayoutView, slot: Slot) {
  return keyName(view.board.definition, view.document, slot, { geometry: view.board.geometry });
}

/**
 * A title or body with its key and layer markers written as words, for the CLI: "S hold ⌥ (left ring, home row, Layer 0)" and "Magic layer".
 * The review's own revision is read, so a review of an older version still names its keys as they were.
 */
function wordsFor(app: App, review: Pick<BoardReview, "layoutId" | "revisionId">): (text: string) => string {
  const view = getLayout(app, review.layoutId, review.revisionId);
  return (text) =>
    text.replace(/\{(key|layer):([^{}:]+)(?::(\d+))?\}/g, (whole, kind: string, layerId: string, position: string | undefined) => {
      const layer = view.document.layers.find((l) => l.id === layerId);
      if (layer === undefined) return whole;
      if (kind === "layer" || position === undefined) return layerDisplayName(layer.name);
      return reviewKeyName(view, { layerId, position: Number(position) });
    });
}

export function reviewWords(app: App, review: Pick<BoardReview, "layoutId" | "revisionId">, text: string): string {
  return wordsFor(app, review)(text);
}

/** A suggestion's change set as the agent can use it: its ops only while it is still the proposal on the board (D-461). */
function proposalOf(row: ChangeSetRow | undefined, id: string): ReviewFinding["proposal"] {
  if (row === undefined) return { id, title: null, status: "missing", ops: null };
  // The card's fallback title (`toCard`, src/app/proposal-card.ts), so the two never describe one change differently.
  const title = row.title ?? row.explanation.slice(0, 80);
  if (row.status !== "proposed") return { id, title, status: row.status, ops: null };
  return { id, title, status: null, ops: row.ops };
}

function visibleFindings(app: App, layoutId: string, revisionId: string, source: readonly ReviewItem[]) {
  const words = wordsFor(app, { layoutId, revisionId });
  const items = source.filter((item) => item.dismissedAt === null).map((item): ReviewFinding => ({
    id: item.id,
    source: item.source,
    kind: item.kind,
    severity: item.severity,
    title: words(item.title),
    body: words(item.body),
    keys: item.keys,
    layers: item.layers,
    fixes: item.fixes,
    proposal: item.proposalId === null ? null : proposalOf(findChangeSet(app.db, item.proposalId), item.proposalId),
  }));
  return { revisionId, items, hidden: source.length - items.length };
}

/**
 * The newest review of a config with the findings BK has not hidden, in the form the agent acts on (D-461): plain words (no markers),
 * the keys by position, and a suggestion's proposal with the ops that still apply. Findings he hid are his decision, so they are
 * counted and left out.
 */
export function reviewFindings(app: App, ref: string): ReviewFindings {
  const { layoutId, headRevisionId, review, local, ergonomics } = showReview(app, ref);
  return {
    layoutId,
    headRevisionId,
    ...(ergonomics ? { ergonomics: { leftHandPct: ergonomics.leftHandPct, rightHandPct: ergonomics.rightHandPct, pinkyPct: ergonomics.pinkyPct, sameFingerBigramPct: ergonomics.sameFingerBigramPct, topPairs: ergonomics.topSameFingerPairs.slice(0, 3).map((p) => `${p.pair} (${p.finger.replaceAll("-", " ")})`), awkwardShortcuts: ergonomics.awkwardShortcuts.map((s) => `${s.shortcut} on ${s.finger.replaceAll("-", " ")}`) } } : {}),
    ...(local ? { local: visibleFindings(app, layoutId, local.revisionId, local.items) } : {}),
    review: review && {
      id: review.id,
      trigger: review.trigger,
      checkedAt: review.checkedAt,
      ai: { status: review.ai.status, reason: review.ai.reason },
      current: isReviewCurrent(review, headRevisionId),
      freshnessReason: review.freshness?.reason ?? null,
      ...visibleFindings(app, layoutId, review.revisionId, review.items),
    },
  };
}
