// A new keyboard (22, rung 21 part 2): the routes the new-keyboard card calls, in the /api/configs style (D-336). Nothing here writes to a
// device: detect reads USB, preview reads the pinned firmware tree, add stores a board definition, put makes a config with proposals.
//   GET  /api/keyboards/detect[?search=<name>] -> DetectResponse (the keyboards on USB keyloom has no board for, or index entries by name)
//   POST /api/keyboards/preview    PreviewRequest -> PreviewResponse (the board as it would be added, drawn, not stored; 400 no_key_positions
//                                  when the firmware's tree gives no key positions keyloom can read)
//   POST /api/keyboards/add        AddRequest -> AddResponse (201; 400 usage when the home row or controller is missing or wrong, or a
//                                  KeyboardAddCode such as controller_unknown or no_key_positions when keyloom can't add this keyboard yet)
//   POST /api/keyboards/put/preview PutRequest -> PutPreviewResponse (what a put would make, and the layout it gives the board; nothing stored)
//   POST /api/keyboards/put        PutRequest -> PutResponse (201: a new config on the board, with the mapping as proposals, none applied)
//   GET  /api/keyboards/collection -> CollectionResponse (including removed keyboards)
//   POST /api/keyboards/remove|restore CollectionAction -> CollectionKeyboard (configs kept; restore leaves sync paused)
//   POST /api/keyboards/contribute CollectionAction -> ZIP (board-only definition, geometry and CONTRIBUTION.md)
import { z } from "zod";
import { BoardDefinitionSchema, GeometryKeySchema } from "../boards/schema.ts";
import { LayoutSchema } from "../layout/schema.ts";
import { ReviewActivitiesSchema } from "../layout/review-workload.ts";
import { ConfigSchema } from "./configs.ts";
import { CandidateSchema, DetectedKeyboardSchema } from "./detected-keyboards.ts";

export { CandidateSchema, DetectedKeyboardSchema, type ApiCandidate, type DetectedKeyboard } from "./detected-keyboards.ts";

export const KeyboardReadRequestSchema = z.strictObject({ code: z.string().regex(/^[0-9A-Z]{12}$/), restart: z.boolean() });
export type KeyboardReadRequest = z.infer<typeof KeyboardReadRequestSchema>;
export const KeyboardReadProgressSchema = z.union([
  z.object({ state: z.literal("reading"), percent: z.number().int().min(0).max(100) }),
  z.object({ state: z.literal("checking") }),
]);
export type KeyboardReadProgress = z.infer<typeof KeyboardReadProgressSchema>;
export const KeyboardReadResponseSchema = z.union([
  z.object({ state: z.enum(["waiting", "manual"]) }),
  z.object({ state: z.literal("ready"), previewId: z.uuid(), layout: LayoutSchema }),
]);
export type KeyboardReadResponse = z.infer<typeof KeyboardReadResponseSchema>;
export const SaveKeyboardReadSchema = z.strictObject({ previewId: z.uuid(), activities: ReviewActivitiesSchema });
export type SaveKeyboardRead = z.infer<typeof SaveKeyboardReadSchema>;
export const SavedKeyboardReadSchema = z.object({ layoutId: z.string().min(1), revisionId: z.string().min(1), name: z.string().min(1) });
export type SavedKeyboardRead = z.infer<typeof SavedKeyboardReadSchema>;
export const KeyboardReadEventSchema = z.union([
  KeyboardReadProgressSchema, KeyboardReadResponseSchema, z.object({ state: z.literal("failed"), message: z.string() }),
]);

export const DetectResponseSchema = z.object({ keyboards: z.array(DetectedKeyboardSchema), candidates: z.array(CandidateSchema) });
export type DetectResponse = z.infer<typeof DetectResponseSchema>;

export const CollectionKeyboardSchema = z.object({
  boardId: z.string(), name: z.string(), removedAt: z.number().nullable(), layoutId: z.string().nullable(),
  configCount: z.number().int().nonnegative(), paused: z.boolean(), modelled: z.boolean(),
  // Absent from an older server: the row then keeps its contribution action.
  builtIn: z.boolean().optional(),
});
export type CollectionKeyboard = z.infer<typeof CollectionKeyboardSchema>;
export const CollectionResponseSchema = z.object({ keyboards: z.array(CollectionKeyboardSchema) });
export const CollectionActionSchema = z.strictObject({ board: z.string().min(1) });

export const PreviewRequestSchema = z.object({
  candidate: z.string().min(1),
  homeRow: z.number().int().positive().optional(),
  controller: z.string().min(1).optional(),
  layout: z.string().min(1).optional(),
});
export type PreviewRequest = z.infer<typeof PreviewRequestSchema>;

export const PreviewBoardSchema = BoardDefinitionSchema.pick({ display: true }).strip().extend({
  name: z.string(),
  keys: z.array(GeometryKeySchema),
  hands: z.object({ left: z.array(z.number().int()), right: z.array(z.number().int()) }),
  fingers: z.record(z.string(), z.string()),
  thumbs: z.array(z.number().int()),
  rows: z.array(z.object({ name: z.string(), positions: z.array(z.number().int()) })),
  homeRow: z.number().int(),
  flash: z.object({ kind: z.string(), manualReason: z.string().nullable(), steps: z.array(z.string()) }),
  assumedController: z.string().nullable(),
});
export type PreviewBoard = z.infer<typeof PreviewBoardSchema>;

export const PreviewResponseSchema = z.object({
  candidate: z.object({ id: z.string(), name: z.string(), firmware: z.enum(["qmk", "zmk"]) }),
  keyCount: z.number().int(),
  rows: z.array(z.object({ row: z.number().int(), keys: z.number().int() })),
  guessedHomeRow: z.number().int(),
  layout: z.string().nullable(),
  // QMK: every layout macro, when the keyboard has more than one; the page lets the person pick theirs.
  layouts: z.array(z.object({ name: z.string(), keys: z.number().int() })),
  // QMK with several layouts and no default: keyloom's guess, still named after the person picks another, so the page keeps it marked.
  guessedLayout: z.string().nullable(),
  needs: z.array(z.string()),
  controllers: z.array(z.object({ id: z.string(), name: z.string() })),
  board: PreviewBoardSchema.nullable(),
  boardProblem: z.string().nullable(),
  // Why the board can't be drawn, as a code the page says in its own words (R5-06; DeriveErrorCode). The message is the CLI's.
  boardProblemCode: z.string().nullable(),
  // The name to show: "Corne (new)" when a board keyloom already has is called the same (D-336).
  displayName: z.string(),
});
export type PreviewResponse = z.infer<typeof PreviewResponseSchema>;

export const AddRequestSchema = PreviewRequestSchema.extend({ homeRow: z.number().int().positive() });
export type AddRequest = z.infer<typeof AddRequestSchema>;
export const AddResponseSchema = z.object({ boardId: z.string(), name: z.string(), displayName: z.string(), warnings: z.array(z.string()) });
export type AddResponse = z.infer<typeof AddResponseSchema>;

export const LocalFilePreviewRequestSchema = z.object({
  filename: z.string().min(1),
  content: z.string().min(1),
  name: z.string().min(1).optional(),
  homeRow: z.number().int().positive().optional(),
  layout: z.string().min(1).optional(),
});
export type LocalFilePreviewRequest = z.infer<typeof LocalFilePreviewRequestSchema>;

export const LocalFileAddRequestSchema = LocalFilePreviewRequestSchema.extend({
  homeRow: z.number().int().positive(),
  force: z.boolean().optional(),
});
export type LocalFileAddRequest = z.infer<typeof LocalFileAddRequestSchema>;

export const LocalFilePreviewResponseSchema = z.object({
  firmware: z.enum(["qmk", "zmk"]),
  name: z.string(),
  boardId: z.string(),
  keyCount: z.number().int(),
  rows: z.array(z.object({ row: z.number().int(), keys: z.number().int() })),
  guessedHomeRow: z.number().int(),
  layout: z.string().nullable(),
  layouts: z.array(z.object({ name: z.string(), keys: z.number().int() })),
  board: PreviewBoardSchema,
});
export type LocalFilePreviewResponse = z.infer<typeof LocalFilePreviewResponseSchema>;

export const PutRequestSchema = z.object({
  from: z.string().min(1),
  board: z.string().min(1),
  name: z.string().min(1).optional(),
  // Source position (as a string key) to the target key chosen for a layer key with no counterpart.
  placements: z.record(z.string(), z.number().int().nonnegative()).optional(),
  // Source layers to carry over; omitted means all non-test layers.
  layers: z.array(z.string().min(1)).optional(),
  reviewActivities: ReviewActivitiesSchema.optional(),
});
export type PutRequest = z.infer<typeof PutRequestSchema>;

const PlacementSchema = z.object({
  blocked: z.string().optional(),
  layerId: z.string(),
  layerName: z.string(),
  source: z.number().int(),
  sourceName: z.string(),
  candidates: z.array(z.object({ target: z.number().int(), name: z.string(), replaces: z.string().optional() })),
});
const PlanSchema = z.object({
  placements: z.array(PlacementSchema),
  layers: z.array(z.object({ source: z.string(), target: z.string(), carried: z.number().int(), guessed: z.number().int(), notCarried: z.number().int() })),
  notCarried: z.array(z.object({ layerName: z.string(), source: z.number().int(), sourceName: z.string(), why: z.string() })),
  combos: z.object({ copied: z.array(z.string()), skipped: z.array(z.object({ id: z.string(), why: z.string() })) }),
  notes: z.array(z.string()),
});

export const PutPreviewResponseSchema = PlanSchema.extend({ name: z.string(), summary: z.string(), after: LayoutSchema, problems: z.array(z.string()) });
export type PutPreviewResponse = z.infer<typeof PutPreviewResponseSchema>;

export const PutResponseSchema = PlanSchema.extend({
  config: ConfigSchema,
  proposals: z.array(z.object({ changeSetId: z.string(), title: z.string(), summary: z.string(), warnings: z.number().int(), changedKeys: z.number().int() })),
});
export type PutResponse = z.infer<typeof PutResponseSchema>;
