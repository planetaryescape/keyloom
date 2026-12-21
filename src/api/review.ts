// The board review (D-340): what keyloom found in a config's head revision, shown without being asked for. The checks fill in at once;
// the agent's part arrives after, announced on the events stream. `:ref` is a config's ID or exact name, as for /api/configs.
//   GET  /api/layouts/:ref/review                       -> ReviewResponse (the newest review, whatever revision it was of; `review` is null before any)
//   POST /api/layouts/:ref/review/run   RunReviewRequest -> ReviewResponse (202: the checks of the head are in; `ai.status` says what is still coming)
//   POST /api/layouts/:ref/review/stop  {}               -> ReviewResponse (R5-17: stops the run going, activity tests included; answers once it has stopped)
//   POST /api/layouts/:ref/review/items/:id/dismiss {}   -> ReviewResponse
//   POST /api/layouts/:ref/review/items/:id/restore {}   -> ReviewResponse
//   GET  /api/events: besides `event: sync` frames, an `event: review` frame (ReviewEvent) whenever a review is made or its agent part changes
// A review is stale when revisions differ or `review.freshness.current` is false. `:id` is a stable item id, URL-encoded.
import { z } from "zod";
import { FixedItemSchema, ReviewItemSchema, fixableFindings } from "../validation/review-item.ts";
import { ReviewActivitiesSchema, ReviewWorkloadSchema } from "../layout/review-workload.ts";
import { BehaviorEvidenceSchema } from "../layout/review-evidence.ts";
import { TypingComparisonSchema } from "./lab.ts";
export { isReviewCurrent } from "../layout/review-evidence.ts";
export { ReviewActivitiesSchema, REVIEW_ACTIVITIES, REVIEW_ACTIVITY_LABELS, workloadVerdictWords, type ReviewActivity } from "../layout/review-workload.ts";

export const AiStatusSchema = z.enum(["pending", "running", "done", "unavailable", "failed"]);
const SummarySchema = z.object({ layers: z.number().int(), keys: z.number().int(), combos: z.number().int() });

export const BoardReviewSchema = z.object({
  id: z.string().min(1),
  layoutId: z.string().min(1),
  /** The revision it is about; its storage row can be refreshed after other input changes. */
  revisionId: z.string().min(1),
  trigger: z.enum(["connect", "apply", "import", "manual"]),
  checkedAt: z.number().finite(),
  checks: z.object({ status: z.literal("done"), summary: SummarySchema }),
  ai: z.object({
    status: AiStatusSchema,
    /** In words, when the agent's part is unavailable or failed: "No model provider is set up." */
    reason: z.string().nullable(),
    model: z.string().nullable(),
    /** The model error kind of a refused look (`no_credits`, `auth`, `permission`, `missing_key`); null otherwise. Absent from older servers. */
    code: z.string().nullable().optional(),
  }),
  workload: ReviewWorkloadSchema.optional(),
  freshness: z.object({ current: z.boolean(), reason: z.string().nullable() }),
  behavior: z.array(BehaviorEvidenceSchema.extend({ proposalId: z.string() })).optional(),
  /** Every item, hidden ones included with `dismissedAt` set. Checks first, then the agent's. */
  items: z.array(ReviewItemSchema),
  /** What the previous review had that this revision no longer produces; each says which review it is fixed since. */
  fixed: z.array(FixedItemSchema),
});
export type BoardReview = z.infer<typeof BoardReviewSchema>;

export const ReviewTypingEvidenceSchema = z.object({
  sessions: z.number().int().nonnegative(),
  analysed: z.number().int().nonnegative(),
  recordedAt: z.number().finite(),
  misfires: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
  testedProposals: z.number().int().nonnegative(),
  comparison: TypingComparisonSchema.optional(),
});
export type ReviewTypingEvidence = z.infer<typeof ReviewTypingEvidenceSchema>;

const ErgonomicSlotSchema = z.object({ layerId: z.string().min(1), position: z.number().int().nonnegative() });

export const StaticErgonomicsSchema = z.object({
  leftHandPct: z.number(),
  rightHandPct: z.number(),
  pinkyPct: z.number(),
  sameFingerBigramPct: z.number(),
  fingers: z.array(z.object({ finger: z.string(), hand: z.enum(["left", "right"]), sharePct: z.number() })),
  topSameFingerPairs: z.array(z.object({ pair: z.string(), finger: z.string(), weightPct: z.number(), slots: z.tuple([ErgonomicSlotSchema, ErgonomicSlotSchema]) })),
  awkwardShortcuts: z.array(z.object({ shortcut: z.string(), modifier: z.string(), key: z.string(), finger: z.string(), slots: z.tuple([ErgonomicSlotSchema, ErgonomicSlotSchema]) })),
  layers: z.array(z.object({
    layerId: z.string(),
    layerName: z.string(),
    layerSharePct: z.number(),
    source: z.enum(["estimated", "observed"]),
    observedPresses: z.number().int().nonnegative().optional(),
    keys: z.record(z.string(), z.number()),
  })),
});
export type StaticErgonomics = z.infer<typeof StaticErgonomicsSchema>;

export const ReviewResponseSchema = z.object({
  layoutId: z.string().min(1),
  headRevisionId: z.string().min(1),
  review: BoardReviewSchema.nullable(),
  local: z.object({
    revisionId: z.string().min(1),
    summary: SummarySchema,
    items: z.array(ReviewItemSchema.refine((item) => item.source === "check" && item.kind !== "suggestion" && item.proposalId === null)),
  }).optional(),
  workloadActivities: ReviewActivitiesSchema.optional(),
  typingEvidence: ReviewTypingEvidenceSchema.optional(),
  ergonomics: StaticErgonomicsSchema.optional(),
});
export type ReviewResponse = z.infer<typeof ReviewResponseSchema>;

/** `activities` saves the profile ([] disables tests); like `force`, supplying it reruns a finished review. Omit it to keep the profile. */
export const RunReviewRequestSchema = z.object({ force: z.boolean().optional(), activities: ReviewActivitiesSchema.optional() }).strict();

const ReviewScopeSchema = z.object({
  type: z.literal("review"),
  layoutId: z.string().min(1),
  revisionId: z.string().min(1),
});
export const ReviewEventSchema = z.union([
  ReviewScopeSchema.extend({ reviewId: z.string().min(1), aiStatus: AiStatusSchema }),
  ReviewScopeSchema.extend({ change: z.literal("visibility") }),
]);
export type ReviewEvent = z.infer<typeof ReviewEventSchema>;

/**
 * What "Fix issues" asks the agent (D-461). One plain sentence, used by the review panel and `keyloom review fix`, so the two surfaces
 * ask the same thing. It carries no instructions: the system prompt says to read the review with `get_review` and answer with one change,
 * and the findings themselves are read at run time, so they cannot drift from the stored review and the visible request stays short.
 */
export const REVIEW_FIX_REQUEST = "Fix what the board review found in this config.";

export function formatFindingRepairRequest(finding: { title: string; body: string; scope: readonly string[] }): string {
  const scope = finding.scope.map((part) => part.trim()).filter(Boolean);
  return [
    `Please investigate this board-review finding and propose a repair for it only: ${finding.title.trim()}`,
    finding.body.trim(),
    scope.length === 0 ? "No specific key or layer was marked; inspect the finding and current layout." : `Marked scope: ${scope.join("; ")}.`,
    "Read the current review and layout first. Preserve existing behavior, explain any uncertainty, and propose a validated change for preview. Do not apply it.",
  ].filter(Boolean).join("\n\n");
}

/** A question about a failed build, with its log, waiting in the chat for the person to check and send (R5-02). */
export type BuildQuestionDraft = { id: string; buildId: string; headRevisionId: string; request: string; sent: boolean };

export type FindingRepairDraft = { id: string; reviewId: string; headRevisionId: string; findingId: string; request: string; sent: boolean } | import("../validation/proposal-recovery.ts").ProposalRecoveryDraft | BuildQuestionDraft;

export function selectableFinding(items: readonly import("../validation/review-item.ts").ReviewItem[], id: string) {
  return fixableFindings(items).find((item) => item.id === id);
}
