// Wire format shared by the server and the browser client. The layout, board and
// geometry schemas are imported from their owning modules, not redefined here.
import { z } from "zod";
import { BoardDefinitionSchema, GeometrySchema } from "../boards/schema.ts";
import { ChangeOpSchema, DecisionDraftSchema, SlotSchema } from "../layout/change.ts";
import { BindingSchema, LayerSchema, LayoutSchema } from "../layout/schema.ts";
import { ConnectedBoardSchema, DetectedKeyboardSchema } from "./detected-keyboards.ts";
import { InstallableToolSchema } from "./tool-install.ts";
import { ValidationResultSchema } from "../validation/result.ts";

export const LayoutSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  boardId: z.string().min(1),
  // When the layout was first saved (its import, today) and the revision the viewer is showing.
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
  revisionId: z.string().min(1),
  // When it was archived, or null. Optional so older senders still parse; a board's own configs are never archived.
  archivedAt: z.number().finite().nullable().optional(),
  // When the editor last opened it, or null; the home wall hangs the most recently opened boards (D-476). Optional for older senders.
  openedAt: z.number().finite().nullable().optional(),
});
export type LayoutSummary = z.infer<typeof LayoutSummarySchema>;

export const LayoutListResponseSchema = z.object({
  layouts: z.array(LayoutSummarySchema),
});

// The revision the detail shows. `undoable` is false for the import revision, which has no parent.
export const RevisionInfoSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().min(1).nullable(),
  origin: z.enum(["import", "editor", "agent", "undo"]),
  summary: z.string(),
  createdAt: z.number().finite(),
  undoable: z.boolean(),
});
export type RevisionInfo = z.infer<typeof RevisionInfoSchema>;

export const LayoutDetailSchema = z.object({
  revision: RevisionInfoSchema,
  document: LayoutSchema,
  board: BoardDefinitionSchema,
  geometry: GeometrySchema,
  // What the head holds as Oryx code that keyloom can now read into the model (D-193); null when nothing, and the page then offers nothing.
  upgrade: z.object({ colours: z.boolean(), tapDances: z.boolean() }).nullable().default(null),
});
export type LayoutDetail = z.infer<typeof LayoutDetailSchema>;

// The portable keyloom layout document `keyloom layout export` writes and `keyloom config new --from import`
// reads back (10, D-032). The response body is exactly the file, so the browser can save it as one.
//   GET  /api/layouts/:ref/export[?rev=R]             -> LayoutExportDocument   (the head when rev is omitted)
export { LayoutExportDocumentSchema } from "../layout/export-document.ts";
export type { LayoutExportDocument } from "../layout/export-document.ts";

// Editing, building and flashing (rung 2). Every route below takes and returns JSON, needs the
// session token like the reads, and reports failure with ApiErrorBody.
//   POST /api/layouts/:ref/check        CheckRequest  -> CheckResponse
//   POST /api/layouts/:ref/parse-binding ParseBindingRequest -> ParseBindingResponse (reads a typed QMK or ZMK expression; writes nothing)
//   POST /api/layouts/:ref/apply        ApplyPayload  -> ApplyResponse     (409 on stale_base or invalid ops)
//   POST /api/layouts/:ref/undo         UndoRequest   -> UndoResponse      (409 when the head moved)
//   POST /api/layouts/:ref/builds       BuildRequest  -> Build             (202; poll GET /api/builds/:id; 400 board_revision_needed when no keyboard says which revision)
//   GET  /api/builds/:id                              -> Build
//   POST /api/builds/:id/cancel         {}            -> Build             (R3-10; 202 at once, poll GET /api/builds/:id for the stop; 409 build_finished
//                                                                           when it ended, or runs in another keyloom; a build never flashes)
//   POST /api/builds/:id/flashes        {}            -> Flash             (202; poll GET /api/flashes/:id)
//   GET  /api/flashes/:id                             -> Flash
//   POST /api/flashes/:id/cancel        {}            -> Flash             (D-501; 409 flash_writing once a write began, flash_finished when it isn't waiting)
//   POST /api/flashes/:id/check         {}            -> FlashCheckResponse (D-501; reads what the keyboard runs, never builds or flashes; 400 usage when it can't be read)
//   GET  /api/layouts/:ref/fitting-revision           -> FittingRevisionResponse (D-502; the newest earlier revision whose layers fit the board)
//   GET  /api/builds/:id/artifact                     -> the firmware file   (D-490; 404 unless the build succeeded)
//   POST /api/builds/:id/reveal         {}            -> {}                  (D-490; shows the file in Finder, macOS only)

export const ApiErrorBodySchema = z.object({
  // `board`: the keyboard a refusal names, for the button that fixes it (R6-07, R6-18), such as the board a dropped export is for;
  // `boardName`: keyloom's own name for it, when the page has no other way to know it (R6-07's Put step).
  // `generic`: the server's catch-all answer, whose message is no sentence for a person, so the page uses its own words (R7-01, D-534).
  error: z.object({
    code: z.string().min(1), message: z.string().min(1), board: z.string().min(1).optional(), boardName: z.string().min(1).optional(),
    generic: z.literal(true).optional(),
  }),
  // Present when ops failed validation, so the editor can point at the slots.
  validation: ValidationResultSchema.optional(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;

export const CheckRequestSchema = z.object({
  baseRevisionId: z.string().min(1),
  ops: z.array(ChangeOpSchema).min(1),
});
export type CheckRequest = z.infer<typeof CheckRequestSchema>;

export const CheckResponseSchema = z.object({ validation: ValidationResultSchema });
export type CheckResponse = z.infer<typeof CheckResponseSchema>;

// The editor's Any field: a firmware expression such as `LCTL_T(KC_A)` or `&mt LCTRL A`, read as the
// importers read one. An expression keyloom doesn't model comes back as a native binding; text that
// isn't an expression at all comes back as ok: false, with a sentence to show.
export const ParseBindingRequestSchema = z.object({
  expression: z.string().max(500),
  // The key it is for, which decides the profile of a QMK mod-tap (home row or not).
  position: z.number().int().nonnegative().optional(),
});
export type ParseBindingRequest = z.infer<typeof ParseBindingRequestSchema>;

export const ParseBindingResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), binding: BindingSchema, native: z.boolean(), note: z.string().optional() }),
  z.object({ ok: z.literal(false), message: z.string().min(1) }),
]);
export type ParseBindingResponse = z.infer<typeof ParseBindingResponseSchema>;

export const ApplyRequestSchema = CheckRequestSchema.extend({
  rollFindingId: z.string().min(1).optional(),
  // One line for the revision history, such as "Layer 2, key 31: Left Alt".
  summary: z.string().min(1).max(200),
  // Why, if the person wants keyloom to remember it: a later change to these keys brings it back (08).
  reason: z.string().max(1000).optional(),
});
export type ApplyRequest = z.infer<typeof ApplyRequestSchema>;

export const ApplyPayloadSchema = z.union([
  ApplyRequestSchema.extend({ rollFindingId: z.never().optional(), rollPreview: z.never().optional() }),
  z.strictObject({ rollPreview: ApplyRequestSchema.required({ rollFindingId: true }) }),
]);
export type ApplyPayload = z.infer<typeof ApplyPayloadSchema>;

export const ApplyResponseSchema = z.object({
  revisionId: z.string().min(1),
  changeSetId: z.string().min(1),
  validation: ValidationResultSchema,
  // The decision written for this change, or null when it had no reason to remember.
  decisionId: z.string().min(1).nullable(),
});
export type ApplyResponse = z.infer<typeof ApplyResponseSchema>;

// Undo names the head it expects to undo, so a stale tab can't undo someone else's change.
// `to` goes back to an earlier revision of the same layout instead of one step; it is still one new revision (D-170).
export const UndoRequestSchema = z.object({ revisionId: z.string().min(1), to: z.string().min(1).optional() });
export type UndoRequest = z.infer<typeof UndoRequestSchema>;

export const UpgradeResponseSchema = z.object({ changed: z.boolean(), message: z.string().min(1), revisionId: z.string().min(1).nullable() });
export type UpgradeResponse = z.infer<typeof UpgradeResponseSchema>;

export const UndoResponseSchema = z.object({ revisionId: z.string().min(1) });
export type UndoResponse = z.infer<typeof UndoResponseSchema>;

// History is the layout's revisions, newest first (18#words, D-102).
//   GET  /api/layouts/:ref/revisions                 -> RevisionListResponse
//   GET  /api/boards                                 -> BoardListResponse     (what the import screen offers)
//   POST /api/import?board=&filename=&name=&activities=prose,shortcuts  <file bytes as application/octet-stream> -> ImportResponse
export const RevisionEntrySchema = RevisionInfoSchema.omit({ undoable: true }).extend({ isHead: z.boolean() });
export type RevisionEntry = z.infer<typeof RevisionEntrySchema>;
export const RevisionListResponseSchema = z.object({ revisions: z.array(RevisionEntrySchema) });

export const BoardChoiceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  vendor: z.string().min(1),
  firmware: z.enum(["qmk", "zmk", "kanata"]),
  keyCount: z.number().int().positive(),
  importers: z.array(z.string().min(1)).min(1),
  // A zmk-config board's keymap file in that repository, such as config/corne_choc_pro.keymap, which its import card names (R7-13).
  keymapFile: z.string().min(1).optional(),
  // The board's keys and display hints, so the top bar can draw each board's silhouette before its layout is open (D-269).
  keys: GeometrySchema.shape.keys.optional(),
  display: BoardDefinitionSchema.shape.display,
  layoutOnly: z.boolean().optional(),
  needsMac: z.boolean().optional(),
}).and(BoardDefinitionSchema.pick({ hands: true, fingers: true, rows: true }).partial());
export type BoardChoice = z.infer<typeof BoardChoiceSchema>;
export const BoardListResponseSchema = z.object({ boards: z.array(BoardChoiceSchema) });

/** The import's refusal of a file over the cap. The route sends it, and the page says it too when Bun refuses the body first (D-534). */
export const IMPORT_TOO_LARGE = "That file is too large to be a layout export.";

export const ImportResponseSchema = z.object({
  layoutId: z.string().min(1),
  revisionId: z.string().min(1),
  name: z.string().min(1),
  layers: z.number().int().nonnegative(),
  keysPerLayer: z.number().int().nonnegative(),
  warnings: z.array(z.string()),
  // A Karabiner import's edit that stops Karabiner-Elements grabbing the built-in keyboard (R11-01): the "devices" entry to add, and the
  // count of rules keyloom didn't import. `appInstalled`: Karabiner-Elements is on this Mac, so the note can open it (R12-07). Absent for
  // other importers and from older senders.
  karabinerEdit: z.object({ entry: z.string().min(1), unimported: z.number().int().nonnegative(), appInstalled: z.boolean().optional() }).optional(),
});
export type ImportResponse = z.infer<typeof ImportResponseSchema>;

export const BuildRequestSchema = z.object({
  revisionId: z.string().min(1),
  // The board revision to build for, such as "revb". Omitted, keyloom detects the connected keyboard
  // and answers 400 `usage` when none is connected, so the editor can ask.
  boardRevision: z.string().min(1).optional(),
});
export type BuildRequest = z.infer<typeof BuildRequestSchema>;

// What flashing a build will need, known before anyone clicks Flash (D-489, D-490). `manual` holds the board's own steps
// when keyloom can't flash it; `tool` is the program the flash runs and whether it is here.
export const FlashPlanSchema = z.object({
  manual: z.string().nullable(),
  // `canDownload`: no Homebrew, and keyloom can download the tool's pinned release itself (Zapp, D-561). `downloadable`: it could download
  // it here, Homebrew or not, for the way on after a failed Homebrew install (R12-01). Both optional for older servers.
  tool: z.object({ name: InstallableToolSchema, installed: z.boolean(), canInstall: z.boolean(), canDownload: z.boolean().optional(), downloadable: z.boolean().optional(), url: z.string().min(1) }).nullable(),
  canReveal: z.boolean(),
});
export type FlashPlan = z.infer<typeof FlashPlanSchema>;

export const BuildSchema = z.object({
  id: z.string().min(1),
  revisionId: z.string().min(1),
  status: z.enum(["running", "succeeded", "failed"]),
  error: z.string().nullable(),
  // A cause the UI acts on instead of showing `error`: "docker_unavailable" shows the Docker callout (D-488); "cancelled" is a build the
  // person stopped, which the page shows as the Build firmware step again (R3-10); "compile_error" and "too_large" fail the same way every
  // time, so the page offers `lastBuilt` and a question to keyloom instead of Build again (R5-02).
  // "stale_mount" and "stuck_container" fail on the engine's own state, so the page offers a forced restart of it, then the build (R6-09).
  // "source_error" (the layout can't be written as source) fails the same way every time, like compile_error. "folder_not_shared" is a
  // build folder the engine doesn't share, so the page says where and offers the engine's settings (R7-02).
  // "disk_full" is a full Docker disk; the page offers to free Docker's build cache, then Build again (R8-04).
  errorCode: z.enum(["docker_unavailable", "cancelled", "compile_error", "too_large", "stale_mount", "stuck_container", "source_error", "folder_not_shared", "disk_full"]).nullable(),
  // For compile_error and too_large: the newest earlier revision in this one's history that built, or null. Absent on older senders.
  lastBuilt: z.object({ revisionId: z.string().min(1), summary: z.string() }).nullable().optional(),
  // The board revision it was built for, such as "revb", so Build again from a build the page didn't start (a sync's) builds for the same
  // one (PR #306 CodeRabbit). Absent on older senders.
  boardRevision: z.string().min(1).optional(),
  // For stale_mount and stuck_container: the engine keyloom can restart (Colima or a Mac app), or null. Absent on older senders.
  restartEngine: z.string().min(1).nullable().optional(),
  // For folder_not_shared: the folder Docker couldn't see, and the engine that shares folders (null when unknown). Absent on older senders.
  folderNotShared: z.object({ folder: z.string().min(1), engine: z.string().min(1).nullable() }).nullable().optional(),
  flashPlan: FlashPlanSchema,
  startedAt: z.number().finite(),
  finishedAt: z.number().finite().nullable(),
  // The last lines of the build log, oldest first, for a progress view.
  logTail: z.array(z.string()),
});
export type Build = z.infer<typeof BuildSchema>;

export const FlashPermissionCodeSchema = z.enum(["permission_files_and_folders", "permission_input_monitoring"]);
export type FlashPermissionCode = z.infer<typeof FlashPermissionCodeSchema>;
// `not_confirmed`: the write finished, but keyloom couldn't confirm the keyboard came back as this build, so it can be checked again.
// `write_timeout`: the write didn't finish in time and keyloom stopped it, so the keyboard may be in its bootloader; the page offers Flash again (R8-11).
export const FlashErrorCodeSchema = z.enum(["cancelled", "not_confirmed", "write_timeout", "permission_files_and_folders", "permission_input_monitoring"]);
export type FlashErrorCode = z.infer<typeof FlashErrorCodeSchema>;

export const FlashSchema = z.object({
  id: z.string().min(1),
  buildId: z.string().min(1),
  status: z.enum(["waiting_for_bootloader", "writing", "succeeded", "failed"]),
  error: z.string().nullable(),
  startedAt: z.number().finite(),
  finishedAt: z.number().finite().nullable(),
  // What the person must do now, such as "Press the reset button on the Moonlander".
  instruction: z.string().nullable(),
  // What keyloom confirmed after a successful flash, such as "Verified: the keyboard is running build bld_...".
  note: z.string().nullable(),
  verified: z.boolean(),
  logTail: z.array(z.string()),
  // Why it failed as a code the page acts on (D-501): a permission opens its System Settings pane, a cancel offers the flash again.
  // These four are optional so an older server's flash still reads.
  errorCode: FlashErrorCodeSchema.nullable().optional(),
  // While it waits: the permission that kept keyloom from restarting the keyboard itself.
  instructionCode: FlashPermissionCodeSchema.nullable().optional(),
  // Cancel is offered only while this is true: waiting for the bootloader, nothing written yet.
  cancellable: z.boolean().optional(),
  // Check the keyboard again is offered only while this is true: written, not verified, on a board whose running build keyloom can read.
  checkable: z.boolean().optional(),
});
export type Flash = z.infer<typeof FlashSchema>;

// What Check the keyboard again found (R1-15): `this_build` means the flash is now verified. `later_build`: a newer keyloom build has
// replaced it since, so flashing this one again would be a rollback (D-506).
export const FlashCheckResponseSchema = z.object({
  flash: FlashSchema,
  found: z.enum(["this_build", "later_build", "other_build", "missing_halves", "absent", "bootloader", "other_firmware"]),
});
export type FlashCheckResponse = z.infer<typeof FlashCheckResponseSchema>;

// The newest earlier revision the board can draw (R1-20), for a layout that no longer matches its board.
export const FittingRevisionResponseSchema = z.object({
  revision: z.object({ id: z.string().min(1), summary: z.string(), createdAt: z.number().finite() }).nullable(),
});
export type FittingRevisionResponse = z.infer<typeof FittingRevisionResponseSchema>;

// Chat (rung 3). Same token and error conventions as above.
//   POST /api/layouts/:ref/chat           ChatRequest -> text/event-stream of ChatEvent
//                                         (400 usage, 404 not_found, 409 busy, 429/502/503 model failures, as ApiErrorBody, before the stream opens)
//   GET  /api/layouts/:ref/conversations              -> ConversationListResponse
//   GET  /api/conversations/:id                       -> ConversationDetail
// The stream is Server-Sent Events frames (`event: <type>` and `data: <ChatEvent JSON>`) read from a
// fetch response, because EventSource cannot POST. It always ends with `done` or `error`.

export const ChatSelectionSchema = z.object({
  layerId: z.string().min(1),
  positions: z.array(z.number().int().nonnegative()).min(1).max(500),
});
export type ChatSelection = z.infer<typeof ChatSelectionSchema>;

export * from "./artifacts.ts";
export const QuestionKindSchema = z.enum([
  "single_choice",
  "multiple_choice",
  "short_text",
  "keyboard_or_config",
  "layer",
  "key",
]);
export type QuestionKind = z.infer<typeof QuestionKindSchema>;

export const QuestionOptionSchema = z.object({
  id: z.string().min(1).optional(),
  label: z.string().min(1),
  description: z.string().min(1).optional(),
  recommended: z.boolean().optional(),
});
export type QuestionOption = z.infer<typeof QuestionOptionSchema>;

// The agent's question to BK (D-380, Rung 27): options or interactive selection, recommended marked. `answer` is null while open.
export const QuestionCardSchema = z.object({
  toolUseId: z.string().min(1),
  kind: QuestionKindSchema.optional(),
  question: z.string().min(1),
  options: z.array(QuestionOptionSchema).default([]),
  // What matters for this choice and where it sits in the run (D-452). Absent on a question stored before it, and from an older server.
  considerations: z.array(z.string()).optional(),
  step: z.object({ n: z.number().int().min(1), of: z.number().int().min(1) }).optional(),
  // BK applied the proposal this question refines instead of answering it, so the card reads "Skipped" (D-452).
  skipped: z.boolean().optional(),
  // BK applied another proposal of the conversation instead, so the question was closed and the card reads "Closed" (D-452).
  closed: z.boolean().optional(),
  // The change set this question refines (D-452); absent when it refines nothing. Applying that one skips the question, and applying any other closes it.
  refines: z.string().optional(),
  placeholder: z.string().optional(),
  targetBoard: z.string().optional(),
  targetLayer: z.string().optional(),
  allowedPositions: z.array(z.number().int().nonnegative()).optional(),
  allowedLayers: z.array(z.string()).optional(),
  allowedKeyboards: z.array(z.string()).optional(),
  allowOther: z.boolean(),
  answer: z.string().nullable(),
});
export type QuestionCard = z.infer<typeof QuestionCardSchema>;

/** The longest chat message the server takes. */
export const CHAT_MESSAGE_MAX = 8000;

export const ChatRequestSchema = z.object({
  presentationVersion: z.literal(1, { error: "Unsupported presentation version. Upgrade keyloom or omit presentationVersion for legacy chat." }).optional(),
  // Omitted to start a conversation; its id comes back in the `start` event.
  conversationId: z.string().min(1).optional(),
  message: z.string().min(1).max(CHAT_MESSAGE_MAX).optional(),
  // The answer to the question the conversation is waiting on, in place of a message (D-382).
  answer: z.object({ toolUseId: z.string().min(1), text: z.string().min(1).max(500) }).optional(),
  // The keys selected in the editor when the message was sent (D-012).
  selection: ChatSelectionSchema.optional(),
  // Key changes kept on the board but not applied (D-317), so the agent knows what BK is in the middle of.
  drafts: z.array(z.object({ layerId: z.string().min(1), position: z.number().int().nonnegative(), binding: BindingSchema, sensorBindings: LayerSchema.shape.sensorBindings.unwrap().nullable().optional() })).max(100).optional(),
}).refine((r) => (r.message === undefined) !== (r.answer === undefined), { message: "send either a message or an answer to the open question" });
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const ProposalCardSchema = z.object({
  changeSetId: z.string().min(1),
  // The alternatives from one propose_changes call share a group, so the panel can compare them. Null for a lone change set.
  proposalGroup: z.string().nullable(),
  // The change set this one revised, which is now `superseded` (D-452). Null or absent for a first proposal, and absent from an older server.
  supersedes: z.string().nullable().optional(),
  title: z.string().min(1),
  explanation: z.string(),
  tradeoffs: z.object({ gains: z.array(z.string()), costs: z.array(z.string()) }),
  // What keyloom will remember if this is applied (rung 6, 08); null when the change set carries no reason.
  decisionDraft: DecisionDraftSchema.nullable(),
  status: z.enum(["proposed", "applied", "rejected", "superseded"]),
  validation: ValidationResultSchema,
  ops: z.array(ChangeOpSchema),
});
export type ProposalCard = z.infer<typeof ProposalCardSchema>;

// A priority BK stated (rung 4, 08): shown as a chip with a remove button.
//   DELETE /api/priorities/:id            -> 204   (404 not_found; the decision is retired, not erased)
export const PriorityCardSchema = z.object({
  id: z.string().min(1),
  priorityKind: z.enum(["pinned", "rarely_used", "frequent", "willing_to_relearn"]),
  // BK's words as he said them.
  statement: z.string().min(1),
  reason: z.string(),
  subject: z.object({ slots: z.array(SlotSchema).optional(), functions: z.array(z.string().min(1)).optional() }),
  // Ids of his messages it came from, so a reopened conversation shows the chip under the right reply.
  sourceMessageIds: z.array(z.string()),
  createdAt: z.number().finite(),
});
export type PriorityCard = z.infer<typeof PriorityCardSchema>;

// Which provider answers, so the panel can say so and, when none is set up, list every way to set one up (19).
//   GET  /api/chat/provider                           -> ChatProviderStatus
export const ChatProviderIdSchema = z.enum(["anthropic", "openrouter", "codex", "openai"]);
export const ChatProviderStatusSchema = z.object({
  backup: ChatProviderIdSchema.optional(),
  // What the next new conversation uses; null when no provider has a credential, which is the missing-key state.
  active: z.object({ provider: ChatProviderIdSchema, model: z.string().min(1), effort: z.string().min(1) }).nullable(),
  // Set when something outranks the config file, so the picker can say why a choice would not apply: the --provider flag or KEYLOOM_PROVIDER.
  lockedBy: z.enum(["--provider", "KEYLOOM_PROVIDER"]).nullable().default(null),
  // Where a pasted key is saved (D-496); null on a computer with none, where the setup shows the environment variable instead.
  keyStore: z.enum(["keychain", "secret-service"]).nullable().default(null),
  // A `codex login` the server started: waiting until the browser sign-in ends, then idle, or failed with a reason.
  codexSignIn: z.discriminatedUnion("state", [
    z.object({ state: z.literal("idle") }),
    z.object({ state: z.literal("waiting"), url: z.string().url().nullable() }),
    z.object({ state: z.literal("failed"), reason: z.string().min(1) }),
  ]).default({ state: "idle" }),
  providers: z.array(z.object({
    id: ChatProviderIdSchema,
    endpoint: z.string().optional(),
    label: z.string().min(1),
    codexAuth: z.enum(["chatgpt", "api_key"]).optional(),
    // Where the key comes from, with its last four characters only. Never the key.
    credential: z.object({ source: z.enum(["environment", "keychain", "secret-service"]), last4: z.string().max(4) }).nullable().default(null),
    // False only for Codex when its CLI isn't installed, so signing in isn't offered.
    installed: z.boolean().default(true),
    // True when keyloom can install this provider's CLI here with Homebrew (Codex only, R3-24), so the setup offers Install Codex.
    canInstall: z.boolean().default(false),
    // What a conversation on this provider uses when the config names no model.
    defaultModel: z.string().min(1),
    ready: z.boolean(),
    // What to do to use it, as a sentence for the missing-key state.
    setup: z.string().min(1),
    // A command to copy, when there is one.
    command: z.string().min(1),
  })),
});
export type ChatProviderStatus = z.infer<typeof ChatProviderStatusSchema>;
// What a backend may answer: the setup fields have defaults, so a backend that predates them still parses.
export type ChatProviderStatusInput = z.input<typeof ChatProviderStatusSchema>;

//   POST /api/chat/provider   ChatProviderChoice -> ChatProviderStatus   (writes <data dir>/config.json; the next conversation uses it)
export const ChatProviderChoiceSchema = z.object({
  backup: ChatProviderIdSchema.optional(),
  endpoint: z.string().trim().min(1).max(2048).optional(),
  apiKey: z.string().trim().min(1).max(512).optional(),
  forgetKey: z.boolean().optional(),
  provider: ChatProviderIdSchema,
  // Omitted means the provider's default model.
  model: z.string().trim().min(1).optional(),
});
export type ChatProviderChoice = z.infer<typeof ChatProviderChoiceSchema>;

export const ProviderModelsRequestSchema = ChatProviderChoiceSchema.pick({ provider: true, endpoint: true, apiKey: true, forgetKey: true }).strict();
export type ProviderModelsRequest = z.infer<typeof ProviderModelsRequestSchema>;
export const ProviderModelsResponseSchema = z.object({ models: z.array(z.string().min(1)).min(1) });

// Setting up a provider from the app (D-496). Each answers with the ChatProviderStatus the next message sees.
//   POST   /api/chat/provider/key              ChatProviderKey -> ChatProviderKeySaved  (400 key_malformed | key_rejected, 409 key_from_environment, 503 key_store_unavailable, 502 key_store_failed)
//   DELETE /api/chat/provider/key/<provider>   -> ChatProviderStatus
//   POST   /api/chat/provider/codex-login      -> ChatProviderStatus  (starts `codex login`; poll the status until codexSignIn is no longer waiting)
//   DELETE /api/chat/provider/codex-login      -> ChatProviderStatus  (stops waiting)
export const ChatKeyProviderSchema = z.enum(["anthropic", "openrouter"]);
export const ChatProviderKeySchema = z.object({ provider: ChatKeyProviderSchema, key: z.string().min(1).max(1024) });
export type ChatProviderKey = z.infer<typeof ChatProviderKeySchema>;
// `checked` is false when the provider couldn't be asked (no network): the key is saved, and the first message tells.
export const ChatProviderKeySavedSchema = z.object({ status: ChatProviderStatusSchema, checked: z.boolean() });
export type ChatProviderKeySaved = z.infer<typeof ChatProviderKeySavedSchema>;

export const ChatUsageSchema = z.object({
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  cacheReadTokens: z.number().int().nonnegative(),
  cacheCreationTokens: z.number().int().nonnegative(),
});

// Recorded facts for one request, not a recomputation from today's model settings or prices.
export const ChatAccountingSchema = z.object({
  provider: ChatProviderIdSchema,
  model: z.string(),
  usage: ChatUsageSchema,
  costUsd: z.number().nonnegative().optional(),
});
export type ChatAccounting = z.infer<typeof ChatAccountingSchema>;

// `refused`: the model declined even after the server-side fallback. `truncated`, `context_full` and
// `iteration_limit` mean the reply is incomplete; the panel should say so.
export const ChatOutcomeSchema = z.object({
  conversationId: z.string().min(1),
  messageIds: z.array(z.string().min(1)),
  status: z.enum(["awaiting_answer", "complete", "refused", "truncated", "context_full", "iteration_limit"]),
  text: z.string(),
  proposals: z.array(ProposalCardSchema),
  priorities: z.array(PriorityCardSchema),
  // Set with the status `awaiting_answer`.
  question: QuestionCardSchema.optional(),
  provider: ChatProviderIdSchema,
  model: z.string(),
  effort: z.string(),
  usage: ChatUsageSchema,
  // What the provider charged, when it says (OpenRouter does; Codex and Anthropic don't).
  costUsd: z.number().nonnegative().optional(),
  iterations: z.number().int().nonnegative(),
});
export type ChatOutcome = z.infer<typeof ChatOutcomeSchema>;

export const ChatEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), conversationId: z.string().min(1), messageId: z.string().min(1) }),
  z.object({ type: z.literal("text"), delta: z.string() }),
  // A tool the agent is running ("get_layout", "propose_changes"), for a progress line.
  z.object({ type: z.literal("tool"), name: z.string().min(1) }),
  z.object({ type: z.literal("proposal"), proposal: ProposalCardSchema }),
  // A priority the agent just recorded from what BK said (rung 4).
  z.object({ type: z.literal("priority"), priority: PriorityCardSchema }),
  z.object({ type: z.literal("done"), outcome: ChatOutcomeSchema }),
  z.object({ type: z.literal("error"), code: z.string().min(1), message: z.string().min(1) }),
]);
export type ChatEvent = z.infer<typeof ChatEventSchema>;

export const CopyHandoffSchema = z.object({ layoutId: z.string(), conversationId: z.string(), runId: z.string(), requestId: z.string() });

export const ChatPresentationSchema = z.object({
  viewIntents: z.array(ViewIntentSchema).max(8).optional(),
  handoff: CopyHandoffSchema.optional(),
  version: z.literal(1), userMessageId: z.string().min(1),
  // Absent on older recordings and when execution did not return usage.
  accounting: ChatAccountingSchema.optional(),
  questionToolUseId: z.string().min(1).max(128).optional(),
  questionRefines: z.string().min(1).max(80).optional(),
  status: z.enum(["running", "waiting_user", "completed", "incomplete", "failed", "cancelled", "unobserved"]),
  operations: z.array(z.object({
    id: z.string().min(1), tool: z.string().max(64), label: z.string().max(80),
    status: z.enum(["running", "succeeded", "failed", "declined", "partial", "unknown"]),
    durationMs: z.number().int().nonnegative(), validationCodes: z.array(z.string().max(64)).max(8),
    failureCode: z.enum(["invalid_input", "function_id", "unknown_layer", "tool_error"]).optional(),
    references: z.array(z.object({ kind: z.enum(["config", "proposal", "priority", "decision"]), id: z.string().max(80) })).max(8),
    accepted: z.number().int().nonnegative(), declined: z.number().int().nonnegative(),
  })).max(64),
  messages: z.array(z.object({ id: z.string().min(1), kind: z.enum(["working_note", "answer"]), text: z.string(), messageId: z.string().min(1).optional() })).max(64),
  // Typed result cards under the reply (D-467). Absent on older recordings. The list is bounded here; each card is narrowed to
  // `AgentArtifact` where it is shown (`transcript.ts`), so a stored row and this schema stay interchangeable.
  artifacts: z.array(z.unknown()).max(4).optional(),
  // Why a failed run stopped (D-517): the code the chat maps to its buttons, and the provider's sentence.
  failure: z.object({ code: z.string().min(1).max(64), message: z.string().max(2000) }).optional(),
  effectsMayHaveOccurred: z.boolean(), warning: z.string().nullable(), detailsTruncated: z.boolean(),
});
export type ChatPresentation = z.infer<typeof ChatPresentationSchema>;
export const ObservedChatEventSchema = z.discriminatedUnion("type", [
  ...ChatEventSchema.options,
  z.object({ type: z.literal("presentation"), presentation: ChatPresentationSchema }),
]);
export type ObservedChatEvent = z.infer<typeof ObservedChatEventSchema>;

export const ConversationSummarySchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  createdAt: z.number().finite(),
  // What came of it, so two conversations about the same thing read apart in the list (P3 review). Absent from older servers.
  outcome: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("applied"), title: z.string() }),
      z.object({ kind: z.literal("options"), count: z.number().int().positive() }),
      z.object({ kind: z.literal("talk") }),
    ])
    .optional(),
});
export type ConversationSummary = z.infer<typeof ConversationSummarySchema>;

export const ConversationListResponseSchema = z.object({ conversations: z.array(ConversationSummarySchema) });
export type ConversationListResponse = z.infer<typeof ConversationListResponseSchema>;

export const ChatMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  toolCalls: z.array(z.string()),
  selection: ChatSelectionSchema.nullable(),
  createdAt: z.number().finite(),
  // The question this reply asked, open or answered (D-381).
  question: QuestionCardSchema.optional(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const PreparationSummarySchema = z.object({ operationId: z.string().max(128), tool: z.enum(["put_config", "create_config", "propose_changes", "record_priority", "update_decision_outcome"]), references: z.array(z.object({ kind: z.enum(["config", "proposal", "priority", "decision"]), id: z.string().max(80) })).max(2) });

export const ConversationDetailSchema = z.object({
  preparationReceipts: z.array(z.object({ userMessageId: z.string(), preparations: z.array(PreparationSummarySchema).max(64) })).optional(),
  presentations: z.array(ChatPresentationSchema).optional(),
  // The provider and model it started on and stays on (D-111); model is null for one from before it was recorded.
  conversation: ConversationSummarySchema.extend({ layoutId: z.string().min(1), provider: ChatProviderIdSchema, model: z.string().nullable() }),
  messages: z.array(ChatMessageSchema),
  proposals: z.array(ProposalCardSchema),
  priorities: z.array(PriorityCardSchema),
});
export type ConversationDetail = z.infer<typeof ConversationDetailSchema>;

// Applying a stored proposal (rung 3). Same token and error conventions as the editor routes above.
//   POST /api/change-sets/:id/apply       {} -> ApplyResponse   (404 not_found; 400 usage when the change set is no
//                                                                 longer proposed; 409 stale_base or validation_failed)
// It applies the change set exactly as stored, against the head, and marks its siblings superseded. It
// never builds or flashes.

// Decisions (rung 6, 08): what keyloom remembers about why keys are where they are.
//   GET    /api/layouts/:ref/decisions             -> DecisionListResponse     (retired ones are left out)
//   PATCH  /api/decisions/:id    DecisionPatch     -> DecisionCard             (400 usage on an empty field)
//   DELETE /api/decisions/:id                      -> 204                      (retires it; the record stays)
//   GET    /api/layouts/:ref/outcome-questions     -> OutcomeQuestionsResponse (the 7-day question, Q6)
//   POST   /api/decisions/:id/outcome  OutcomeAnswer -> DecisionCard           (400 usage when it no longer applies)
export const DecisionStatusSchema = z.enum(["hypothesis", "tried_helpful", "tried_unhelpful", "superseded", "retired"]);

export const DecisionCardSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["choice", "priority"]),
  priorityKind: z.enum(["pinned", "rarely_used", "frequent", "willing_to_relearn"]).nullable(),
  status: DecisionStatusSchema,
  goal: z.string(),
  choice: z.string(),
  reason: z.string(),
  scope: z.object({ apps: z.array(z.string()), habits: z.array(z.string()) }),
  subject: z.object({ slots: z.array(SlotSchema).optional(), functions: z.array(z.string().min(1)).optional() }),
  outcomeNote: z.string().nullable(),
  // The decision that replaced this one; null while it is active, or when it was overridden without a recorded reason.
  supersededBy: z.string().nullable(),
  // The link back to the words it came from (08): the conversation and BK's messages in it.
  conversationId: z.string().nullable(),
  sourceMessageIds: z.array(z.string()),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
});
export type DecisionCard = z.infer<typeof DecisionCardSchema>;

export const DecisionListResponseSchema = z.object({ decisions: z.array(DecisionCardSchema) });
export type DecisionListResponse = z.infer<typeof DecisionListResponseSchema>;

export const DecisionPatchSchema = z
  .object({
    goal: z.string().min(1).max(500),
    choice: z.string().min(1).max(500),
    reason: z.string().min(1).max(1000),
    scope: z.object({ apps: z.array(z.string().min(1)).max(20), habits: z.array(z.string().min(1)).max(20) }),
    // BK may move a decision between these; superseded and retired are set by keyloom and by Retire.
    status: z.enum(["hypothesis", "tried_helpful", "tried_unhelpful"]),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, { message: "nothing to change" });
export type DecisionPatch = z.infer<typeof DecisionPatchSchema>;

export const OutcomeQuestionsResponseSchema = z.object({
  questions: z.array(z.object({ decision: DecisionCardSchema, flashedAt: z.number().finite() })),
});
export type OutcomeQuestionsResponse = z.infer<typeof OutcomeQuestionsResponseSchema>;

// Either a verdict in BK's words, or "not now", which ends the question and leaves the decision a hypothesis.
export const OutcomeAnswerSchema = z.union([
  z.object({ status: z.enum(["tried_helpful", "tried_unhelpful"]), note: z.string().trim().min(1).max(500) }),
  z.object({ dismiss: z.literal(true) }),
]);
export type OutcomeAnswer = z.infer<typeof OutcomeAnswerSchema>;

// Keyboard sync (rung 13, 17): where each keyboard stands against its layout's head, and what turns that into a flash.
//   GET  /api/sync                       -> SyncStatusResponse
//   POST /api/sync        SyncNowRequest -> SyncNowResponse   (202; 400 usage when the board can't be synced right now, with the reason)
//   POST /api/sync/auto   AutoSyncRequest -> SyncStatusResponse (400 usage when auto-sync can't be on yet)
//   POST /api/sync/pause  PauseRequest   -> SyncStatusResponse
//   POST /api/sync/disable-remapping DisableRemappingRequest -> SyncStatusResponse (400 usage when the board is not a software remapper or kanata is not running)
//   POST /api/sync/replace-foreign  SyncNowRequest -> SyncStatusResponse  (MacBook: replaces a kanata config keyloom didn't write, keeping a copy; R1-17)
//   POST /api/sync/confirm-exit-chord DisableRemappingRequest -> SyncStatusResponse (400 kanata_still_running while kanata answers,
//                                    kanata_unreadable when its port neither answers nor refuses; R1-18, D-497; kanata_not_seen
//                                    when keyloom hasn't seen kanata run its config in the last 10 minutes, D-509)
// A refused sync answers 400 with a code the page maps to an action (R1-16): archived, not_on_keyboard, cant_sync, not_connected,
// kanata_not_running, kanata_foreign, foreign_firmware, busy, unproven, keyboard_removed, kanata_still_running, kanata_unreadable,
// kanata_not_foreign, kanata_not_seen, disable_failed (kanata didn't take Disable remapping, R7-08); "usage" otherwise.
//   GET  /api/events                     -> text/event-stream of SyncEvent; the first frame is the current state
const ReadSourceSchema = z.enum(["keyboard", "import"]);
export const SyncStateSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("in_sync") }),
  z.object({ kind: z.literal("recovered"), source: ReadSourceSchema }),
  z.object({
    kind: z.literal("syncing"),
    step: z.enum(["building", "restarting", "writing", "verifying"]),
    syncId: z.string().min(1),
    startedAt: z.number().finite(),
    trigger: z.enum(["auto", "manual"]),
  }),
  z.object({
    kind: z.literal("behind"),
    // Revisions between what the keyboard runs and the head; null when keyloom can't count them.
    changes: z.number().int().nonnegative().nullable(),
    why: z.enum(["waiting", "auto_off", "paused", "unproven", "failed", "unknown_build", "other_config", "changed_since", "remapping_off"]),
    error: z.string().nullable(),
  }),
  // `instructionCode`: a permission that would let keyloom do it itself next time, such as "permission_input_monitoring" (R9-01). Absent
  // when there is none, and on older senders.
  z.object({ kind: z.literal("needs_hand"), instruction: z.string(), reason: z.string(), instructionCode: z.string().optional() }),
  // changes: what was applied since the last build keyloom put on the keyboard, when it knows (see SyncFacts.lastKnown).
  // `firstFlash`: keyloom sees this board only once its firmware is on it, and it never has been (R6-10). Absent on older senders.
  z.object({ kind: z.literal("not_connected"), changes: z.number().int().nonnegative().nullable().optional(), firstFlash: z.literal(true).optional() }),
  z.object({ kind: z.literal("not_keyloom"), detail: z.string() }),
]);
export type SyncState = z.infer<typeof SyncStateSchema>;

export const SyncRunSchema = z.object({
  id: z.string().min(1),
  trigger: z.enum(["auto", "manual"]),
  status: z.enum(["building", "flashing", "succeeded", "failed", "cancelled"]),
  step: z.string(),
  revisionId: z.string().min(1),
  failure: z.string().nullable(),
  error: z.string().nullable(),
  /**
   * A failed build's or flash's code, such as "docker_unavailable" (R3-05) or "write_timeout" (R8-11), or the sync's own, such as
   * "flash_tool_missing" (R9-10). Absent on older senders.
   */
  errorCode: z.string().nullable().optional(),
  /** The build this sync made, so Build and flash can open on it (R8-01). Absent on older senders. */
  buildId: z.string().min(1).nullable().optional(),
  flashId: z.string().min(1).nullable().optional(),
  startedAt: z.number().finite(),
  finishedAt: z.number().finite().nullable(),
  timings: z.object({
    waitMs: z.number().nullable(),
    buildMs: z.number().nullable(),
    flashMs: z.number().nullable(),
    totalMs: z.number().nullable(),
  }),
});

export const BoardSyncSchema = z.object({
  setupDevices: z.array(DetectedKeyboardSchema).optional(),
  boardId: z.string().min(1),
  boardName: z.string().min(1),
  // A software remapper (the MacBook's keyboard): Apply writes a config and reloads it, with no build or flash (21). Absent on older senders.
  remapper: z.boolean().optional(),
  // A remapper on a computer that isn't a Mac: its sync line says so and offers no steps (D-673). Absent on older senders.
  needsMac: z.boolean().optional(),
  layoutId: z.string().min(1),
  layoutName: z.string().min(1),
  headRevisionId: z.string().min(1),
  otherLayouts: z.number().int().nonnegative(),
  state: SyncStateSchema,
  otherReads: z.array(z.object({ layoutId: z.string(), revisionId: z.string(), source: ReadSourceSchema })).optional(),
  auto: z.object({
    on: z.boolean(),
    choice: z.boolean().nullable(),
    paused: z.boolean(),
    proven: z.boolean(),
    provenAt: z.number().nullable(),
    dueAt: z.number().nullable(),
    /** A remapper only: keyloom saw kanata running its config recently, so the exit-chord button can prove the chord (D-509). */
    exitChordReady: z.boolean().optional(),
  }),
  last: SyncRunSchema.nullable(),
  // A remapper's failed apply only: the config has one version, so the line offers no way back to an earlier one (R11-04). Absent on older senders.
  firstVersion: z.boolean().optional(),
});
export type BoardSync = z.infer<typeof BoardSyncSchema>;

export const SyncStatusResponseSchema = z.object({ boards: z.array(BoardSyncSchema) });
export type SyncStatusResponse = z.infer<typeof SyncStatusResponseSchema>;

export const SyncNowRequestSchema = z.object({ layoutId: z.string().min(1) });
export type SyncNowRequest = z.infer<typeof SyncNowRequestSchema>;

export const SyncNowResponseSchema = z.object({
  result: z.enum(["started", "already_running", "in_sync", "queued"]),
  boards: z.array(BoardSyncSchema),
});
export type SyncNowResponse = z.infer<typeof SyncNowResponseSchema>;

export const AutoSyncRequestSchema = z.object({ boardId: z.string().min(1), enabled: z.boolean() });
export const PauseRequestSchema = z.object({ boardId: z.string().min(1), paused: z.boolean() });
export const DisableRemappingRequestSchema = z.object({ boardId: z.string().min(1) });

// `newKeyboards`: keyboards on USB keyloom has no board for, from the engine's own reads (D-336); absent from older senders.
// `setupBoards`: boards keyloom knows that are on USB but have no config yet, so the page can offer to put one on (absent from older senders).
// `menuBar`: what the desktop app's menu-bar extra shows, worded by the server so the app carries no product text (D-325). Absent on older senders.
export const MenuBarSchema = z.object({
  /** The board that most needs looking at, as the header words it. */
  summary: z.string(),
  /** Short text beside the menu-bar icon, or null when every keyboard is fine. */
  title: z.string().nullable(),
  /** One line per board, in the order `keyloom sync status` lists them. */
  lines: z.array(z.object({ boardId: z.string(), text: z.string() })),
  /** The config Sync now would put on its keyboard, or null when nothing is waiting. */
  syncLayoutId: z.string().nullable(),
  /** Changes since the previous frame on this stream that deserve a native notification. */
  notices: z.array(z.object({ title: z.string(), body: z.string() })),
});
export type MenuBar = z.infer<typeof MenuBarSchema>;
export const SyncEventSchema = z.object({
  type: z.literal("sync"), boards: z.array(BoardSyncSchema), newKeyboards: z.array(DetectedKeyboardSchema).optional(),
  // Known boards on USB with no config yet: the page offers to put one on, or import one (D-336).
  setupBoards: z.array(DetectedKeyboardSchema).optional(), connectedBoards: z.array(ConnectedBoardSchema).optional(), menuBar: MenuBarSchema.optional(),
});
export type SyncEvent = z.infer<typeof SyncEventSchema>;

export const LayoutUpdatedEventSchema = z.object({
  type: z.literal("layout.updated"),
  layoutId: z.string().min(1),
  revisionId: z.string().min(1).optional(),
});
export type LayoutUpdatedEvent = z.infer<typeof LayoutUpdatedEventSchema>;
import { ViewIntentSchema } from "./open-view.ts";
