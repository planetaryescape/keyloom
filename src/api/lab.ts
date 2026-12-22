// The typing lab (rung 22, 24-typing-lab.md, D-314): the routes its screens call.
//   GET  /api/lab/:layout/passages               -> LabPassagesResponse (the passages, and whether this board can be recorded)
//   GET  /api/lab/:layout/sessions               -> LabSessionsResponse (newest first)
//   POST /api/lab/:layout/recording   StartRecordingRequest -> RecordingResponse (201; 400 usage when no keyboard is listening,
//                                                   409 recording_running when a recording is already running, 409 busy when
//                                                   another app holds the keyboard)
//   POST /api/lab/recording/stop      StopRecordingRequest  -> LabSessionResponse (the session saved; 400 usage when no keys were heard,
//                                                   409 not_recording when no recording was running, such as one another tab ended)
//   POST /api/lab/recording/cancel    {}                    -> {} (nothing is saved)
//   GET  /api/lab/sessions/:id                    -> LabReadoutResponse (the session and its read-out, or null when not analysed)
//   POST /api/lab/sessions/:id/analyse {}         -> LabReadoutResponse (replays the recording; proposes what it proves; 503
//                                                   docker_unavailable when Docker stopped the replay, 500 replay_failed for any
//                                                   other replay failure)
//   POST /api/lab/sessions/:id/delete  {}         -> {}
// The read-out carries counts, sentences, per-finger rows and positions to mark on caps, never the typed text or the raw trace.
import { z } from "zod";
import { ProposalCardSchema } from "./http.ts";

const PracticeStepSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), text: z.string() }),
  z.object({ kind: z.literal("hold"), key: z.string().min(1), then: z.string().min(1) }),
]);
export const LabPassageSchema = z.object({
  id: z.string().min(1), title: z.string().min(1), why: z.string(), text: z.string(),
  steps: z.array(PracticeStepSchema).optional(),
});
export const LabPassagesResponseSchema = z.object({
  passages: z.array(LabPassageSchema),
  // False for a board the lab can't listen to (the MacBook through kanata), with why in words.
  canRecord: z.boolean(),
  why: z.string().nullable(),
});
export type LabPassage = z.infer<typeof LabPassageSchema>;
export type LabPassagesResponse = z.infer<typeof LabPassagesResponseSchema>;

export const LabSessionSchema = z.object({
  id: z.string().min(1),
  layoutId: z.string().min(1),
  passageId: z.string(),
  startedAt: z.number().finite(),
  endedAt: z.number().finite(),
  eventCount: z.number().int().nonnegative(),
  analysed: z.boolean(),
  warnings: z.array(z.string()),
  // Keys went missing while it recorded, so it can't be read (R4-14). Optional for older servers.
  incomplete: z.boolean().optional(),
});
export type LabSession = z.infer<typeof LabSessionSchema>;
export const LabSessionsResponseSchema = z.object({ sessions: z.array(LabSessionSchema) });
export const LabSessionResponseSchema = z.object({ session: LabSessionSchema });

export const StartRecordingRequestSchema = z.object({ passageId: z.string().min(1).optional(), text: z.string().max(4000).optional() }).strict();
export type StartRecordingRequest = z.infer<typeof StartRecordingRequestSchema>;
export const RecordingResponseSchema = z.object({ recording: z.object({ passage: LabPassageSchema, startedAt: z.number().finite() }) });
export const StopRecordingRequestSchema = z.object({ typedText: z.string().max(40_000) }).strict();

export const FingerReadoutSchema = z.object({
  finger: z.string(),
  hand: z.enum(["left", "right"]),
  keys: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
  typos: z.number().int().nonnegative(),
  misfires: z.number().int().nonnegative(),
  /** Median time from the previous key down to this finger's key down; 0 when there was no transition to measure. */
  medianMs: z.number().nonnegative(),
});
export type FingerReadout = z.infer<typeof FingerReadoutSchema>;

export const SameFingerRowSchema = z.object({
  finger: z.string(),
  from: z.number().int().nonnegative(),
  to: z.number().int().nonnegative(),
  medianGapMs: z.number().nonnegative(),
});
export type SameFingerRow = z.infer<typeof SameFingerRowSchema>;

export const RollRowSchema = z.object({
  fromFinger: z.string(),
  toFinger: z.string(),
  from: z.number().int().nonnegative(),
  to: z.number().int().nonnegative(),
  rolls: z.number().int().nonnegative(),
  n: z.number().int().nonnegative(),
  medianOverlapMs: z.number().nonnegative(),
});
export type RollRow = z.infer<typeof RollRowSchema>;

export const HoldRowSchema = z.object({
  position: z.number().int().nonnegative(),
  tapsMedianMs: z.number().nonnegative(),
  holdsMedianMs: z.number().nonnegative(),
  termMs: z.number().nonnegative().optional(),
  nearTerm: z.number().int().nonnegative(),
});
export type HoldRow = z.infer<typeof HoldRowSchema>;

export const TypingComparisonSchema = z.object({
  previousSessionId: z.string().min(1),
  previousRecordedAt: z.number().finite(),
  revisionChanged: z.boolean(),
  misfiresBefore: z.number().int().nonnegative(),
  misfiresAfter: z.number().int().nonnegative(),
  errorsBefore: z.number().int().nonnegative(),
  errorsAfter: z.number().int().nonnegative(),
  verdict: z.enum(["improved", "unchanged", "regressed"]),
});
export type TypingComparison = z.infer<typeof TypingComparisonSchema>;

export const LabReadoutSchema = z.object({
  presses: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
  passageId: z.string(),
  counts: z.object({ misfireHold: z.number(), misfireTap: z.number(), typo: z.number(), missed: z.number(), double: z.number() }),
  /** The sentence that leads the fingers block: the slowest finger and the one with most errors, in words. */
  fingersLead: z.string(),
  fingers: z.array(FingerReadoutSchema),
  sameFinger: z.array(SameFingerRowSchema).optional(),
  rolls: z.array(RollRowSchema).optional(),
  holds: z.array(HoldRowSchema).optional(),
  comparison: TypingComparisonSchema.optional(),
  findings: z.array(z.object({
    id: z.string(), kind: z.string(), sentence: z.string(),
    /** The keys to mark on the caps for this finding (layer 0 positions). */
    positions: z.array(z.number().int().nonnegative()),
  })),
  suggestions: z.array(z.object({
    title: z.string(),
    before: z.number(), after: z.number(), removed: z.number(), introduced: z.number(),
    /** One misfire it removes, slowed down: the key held, the next key, the times. */
    example: z.object({ position: z.number().int(), held: z.string(), next: z.string().nullable(), heldMs: z.number(), overlapMs: z.number(), termMs: z.number().nullable() }).nullable(),
    proposal: ProposalCardSchema.nullable(),
    affected: z.array(z.object({ layer: z.string(), keys: z.array(z.string()) })).optional(),
    /** Why keyloom's check refused to propose it on the layout as it is now (R10-12). Null when it was proposed, or never tried (`lab analyse --no-propose`). */
    problem: z.string().nullable().optional(),
  })),
  notes: z.array(z.string()),
});
export type LabReadout = z.infer<typeof LabReadoutSchema>;
export const LabReadoutResponseSchema = z.object({ session: LabSessionSchema, readout: LabReadoutSchema.nullable() });
export type LabReadoutResponse = z.infer<typeof LabReadoutResponseSchema>;
