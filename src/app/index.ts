// The only module src/cli (and src/server) may import (01#modules).
export { readKeyboard } from "./keyboard-read.ts";
export { type App, closeApp, openApp } from "./context.ts";
export { type CollectionKeyboard, listKeyboardCollection, listSetupLayouts, removeKeyboard, restoreKeyboard } from "./keyboard-collection.ts";
export { prepareBoardContribution, exportBoardContribution } from "./board-contribution.ts";
export { drainDeviceConsumers, shutdownDeviceConnections } from "./device-connections.ts";
export { BoardRefusal, BusyError, CredentialError, IncompatibleError, LabCaptureError, LabStartError, ModelError, NotFoundError, NotOpenError, StaleBaseError, UsageError, ValidationFailedError } from "./errors.ts";
export {
  type ApplyOutcome, type ChangeSetView, applyChange, applyOps, checkChange, editorDraft, listChanges, openProposalsOutsideChat, proposeChange, rejectChange, showChange, undo,
} from "./changes.ts";
export { type ParsedBinding, parseBindingExpression } from "./binding-expression.ts";
export {
  type ExportOutcome, type ImportInput, type ImportOutcome, type LayoutView, exportLayout, getLayout, importLayout, layoutExportDocument, layoutForBuild, listLayouts, markOpened, saveKeyboardRead,
} from "./layouts.ts";
export {
  type LayoutExportDocument, type LayoutExportProbe, LAYOUT_EXPORT_KIND, LAYOUT_EXPORT_SCHEMA_VERSION, LayoutExportDocumentSchema, buildLayoutExportDocument, probeLayoutExport,
} from "../layout/export-document.ts";
export { type SettingView, type SettingsView, layoutSettings } from "./firmware-settings.ts";
export { type UploadInput, importUpload } from "./import-upload.ts";
export { lastFittingRevision, listRevisions } from "./history.ts";
export { configsMadeInTurn } from "./made-configs.ts";
export {
  type ConfigView, type ListConfigsOptions, type NewConfigInput, archiveConfig, blankDocument, deleteConfig, listConfigs, newBlankConfig, newConfig, newConfigFromImport, newConfigFromUpload, type NewBlankOutcome, renameConfig, restoreConfig, showConfig,
} from "./configs.ts";
export {
  type CompareView, type KeyChange, type RevisionBrief, type VersionHistory, type VersionMilestone, type VersionView, compareRevision, nameVersion, resolveRevision,
  restoreVersion, versionHistory,
} from "./versions.ts";
export { type Board, type CheckResult, boardDevView, checkBoard, listBoardDefinitions, loadUserBoards, regenerateGeometry, showBoard } from "./boards.ts";
export type { GeometryOptions } from "../boards/geometry.ts";
export { type AddDeps, type AddInput, type AddOutcome, type KeyboardAddCode, KeyboardAddError, type KeyboardPreview, type LocalBoardFileInput, type LocalFilePreview, type PreviewBoard, addKeyboard, addLocalBoardFile, previewKeyboard, previewLocalBoardFile } from "./keyboard-add.ts";
export { type CandidateView, type DetectedKeyboard, type KeyboardDeps, detectKeyboards, findCandidate, searchKeyboards } from "./keyboard-detect.ts";
export { type PutInput, type PutOutcome, type PutPreview, type PutProposal, previewPut, putConfig } from "./keyboard-put.ts";
export { renderLayoutText, renderPositionGrid, selectLayers } from "./render.ts";
export { type CredentialOverrides, type DoctorCheck, runCredentialChecks, runDeviceHelperCheck, runDoctor, runKeyboardChecks, runRemapperChecks, runToolchainChecks } from "./doctor.ts";
export { type DockerReadiness, type EnsureDockerResult, type ToolchainOverrides, dockerAutoStart, dockerReadiness, ensureDocker, reasonWithHint, restartDocker, startDocker } from "./toolchain.ts";
export {
  type RemapperOverrides, EXIT_CHORD_WINDOW_MS, NEEDS_MAC_REMAP, ROOT_KANATA_PATH, applyToRemapper, confirmExitChord, disableRemapperFor, lookAtRemapper, noteKanataSeen, probeRemapper, readRemapper, remapperDoctor, remapperEnv, requireMacRemapper, setupRemapper,
} from "./remapper.ts";
export {
  type ActionResult, type RemapperSetupStatus, type SetupDeps, installKanata, installKarabinerDriver, openSettingsPane, realSetupDeps, remapperSetupStatus, startKanataDaemon,
} from "./remapper-setup.ts";
export { type HandsFreeDeps, type HandsFreeOverrides, type RebootOutcome, rebootKeyboard } from "./keyboard.ts";
export {
  type BuildOptions, type BuildView, type FlashOptions, type FlashView, type GenerateOutcome, buildAndWait, flashAndWait, generateFirmware,
  drainManualFlashTasks, getBuild, getFlash, startBuild, startFlash, cancelBuild, cancelFlash, waitForBuild,
  engineRestartBlocker,
  buildCachePruneBlocker,
  engineRestartWork,
} from "./firmware.ts";
export { type FlashCheck, type FlashCheckFound, checkFlashAgain } from "./flash-check.ts";
export {
  type AutoSyncReport, type BoardSyncView, type RunSyncOptions, type SyncDeps, type SyncEngine, type SyncOptions, type SyncOutcome, type SyncSetup, type SyncState,
  autoSyncStatus, createSyncEngine, pauseAutoSync, runSync, runUseConfig, setAutoSync, syncStatus,
} from "./sync.ts";
export {
  BoardRevisionNeededError, BuildFailedError, BuildFileGoneError, BuildNotCancellableError, EmulateFailedError, FlashFailedError, FlashNotCancellableError, FlashToolMissingError, RebootFailedError, ToolchainUnavailableError,
} from "./firmware-errors.ts";
export { type BuildArtifact, type RevealDeps, buildArtifact, revealBuildArtifact } from "./firmware-artifact.ts";
export type { FlashPlan, FlashTool } from "./firmware-flash-plan.ts";
export { type AgentConfig, CONFIG_FILE, readAgentConfig, readServerPort, writeAgentConfig } from "./agent-config.ts";
export { type EmulateOptions, type EmulateOutcome, emulateLayout } from "./emulate.ts";
export {
  type WorkloadOptions, type WorkloadDeps, type WorkloadReport, type WorkloadSuite, type WorkloadPolicy, type WorkloadEvidence,
  WorkloadSuiteSchema, WorkloadPolicySchema, WORKLOAD_LIMITS, DEFAULT_WORKLOAD_POLICY, builtinWorkloadSuites,
  resolveWorkloadSuite, readWorkloadSuite, evaluateStoredWorkload, compareStoredWorkload,
} from "./workload.ts";
export { SCRIPT_HELP } from "../firmware/emulate/script.ts";
export type { ImportReport } from "../layout/import-report.ts";
export type { Layout } from "../layout/schema.ts";
export { type ChangeOp, ChangeOpSchema } from "../layout/change.ts";
export { describeBinding } from "../layout/functions.ts";
export { type ValidationResult, ValidationResultSchema } from "../validation/result.ts";
export { fixableFindings } from "../validation/review-item.ts";
export { reviewKeyName, rollRepairs } from "./review-read.ts";
export { rollTradeoff } from "../validation/roll-repair.ts";
export type { ChangeSetSource, ChangeSetStatus } from "../persistence/change-sets.ts";
export type { LayoutRow, RevisionRow } from "../persistence/layouts.ts";
export { dataDir, logsDir } from "../persistence/paths.ts";
export {
  type ChatEvent, type ChatOutcome, type ConversationView, type DisplayMessage, type PriorityCard, type ProposalCard, type SendMessageInput,
  listConversationSummaries, showConversation,
} from "./conversations.ts";
// A reply's typed references, as the terminal reads them (D-468).
export { replyReferenceReader, replyReferenceRoutes } from "./references.ts";
// The marker grammar the replies carry, re-exported for the CLI's streaming reader (the module table keeps src/cli off src/layout).
export { type Reference, type ReferencePart, markerAt, markerText, referenceParts } from "../layout/references.ts";
export {
  type DecisionRow, type DecisionStatus, type OutcomeQuestion, type OutcomeStatus, dismissOutcome, editDecision, listDecisions, outcomeQuestions,
  recordOutcome, recordPriority, retireDecision, retirePriority, showDecision,
} from "./decisions.ts";
export {
  type AiStatus, type BoardReview, type FixedItem, type ReviewEvent, type ReviewItem, type ReviewTrigger, type ReviewView, dismissReviewItem, restoreReviewItem, reviewWords, showReview,
} from "./review.ts";
export { ReviewEngine, type ReviewOptions } from "./review-engine.ts";
export { providerModels } from "./provider-models.ts";
export { type ProviderStatus, chooseNextProvider, defaultAgentModel, providerStatus } from "./chat-model.ts";
export { type SaveKeyOptions, cancelCodexSignIn, forgetProviderKey, saveProviderKey, startCodexSignIn } from "./provider-setup.ts";
export { type KeyProvider, KEY_ENV, KEY_PROVIDERS, credentials, isKeyProvider } from "./credentials.ts";
export type { AgentModel } from "../agent/model.ts";
export { PROVIDERS, type ProviderId, isProviderId } from "../agent/provider.ts";
export type { ConversationRow } from "../persistence/conversations.ts";
export { type BackfillOutcome, backfillLayerRefs } from "./layer-ref-backfill.ts";
export { type ConditionalBackfillOutcome, backfillConditionalLayers } from "./conditional-layer-backfill.ts";
export { type UpgradeOffer, type UpgradeOutcome, upgradeLayout, upgradeOffer } from "./upgrade.ts";
export {
  type AnalyseOptions, type LabDeps, type PassageView, type RecordingInProgress, type StoredAnalysis, analyseSession, beginRecording, deleteSession,
  endRecording, labPassages, passageView, realLabDeps, incompleteRecording, sessionAnalysis, sessionContent, sessions as labSessions, labReadout, cannotRecord, fingersLead, type LabReadout, type TypingComparison,
} from "./lab.ts";
export { PlatformUnavailableError, requireCommandSupport, windowsUnavailable } from "../firmware/toolchain/platform-support.ts";
export { WRITE_IN_PROGRESS_MESSAGE, keyboardWriteInProgress } from "../firmware/toolchain/write-guard.ts";
export { SchemaTooNewError, assertDataDirOpenable } from "../persistence/schema-guard.ts";

export { sendMessage } from "./send-message.ts";
export { proposalRecovery } from "./proposal-recovery.ts";
