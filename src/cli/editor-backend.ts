// The server's write interface over the app's use cases (rung 2). The server stays ignorant of
// storage, Docker and Zapp; this adapter is the one place that knows both sides.
import {
  type App, type BuildView, type FlashOptions, type FlashView, type RevealDeps, BoardRefusal, BoardRevisionNeededError, BuildFileGoneError, BuildNotCancellableError, FlashNotCancellableError, FlashToolMissingError, NotFoundError, NotOpenError, cancelBuild, cancelFlash, checkFlashAgain, lastFittingRevision, buildArtifact, revealBuildArtifact, StaleBaseError, UsageError, ValidationFailedError, applyChange, applyOps, checkChange, parseBindingExpression,
  ValidationResultSchema, getBuild, getFlash, importUpload, layoutExportDocument, layoutForBuild, listBoardDefinitions, listRevisions, startBuild, startFlash, undo, upgradeLayout,
  markOpened,
} from "../app/index.ts";
import { karabinerAppInstalled } from "../app/remapper-setup.ts";
import { type EditorBackend, EditorError } from "../server/editor-backend.ts";

type Build = Awaited<ReturnType<EditorBackend["startBuild"]>>;
type Flash = Awaited<ReturnType<EditorBackend["startFlash"]>>;

/** A zmk-config board's keymap file, `config/<keymapName>.keymap` (boards/recipes.ts), which its import card names (R7-13). */
function keymapFileOf(definition: ReturnType<typeof listBoardDefinitions>[number]["definition"]): { keymapFile?: string } {
  const build = definition.revisions[0]?.build;
  return build?.kind === "zmk-west-docker" ? { keymapFile: `config/${build.keymapName}.keymap` } : {};
}

const toBuild = (b: BuildView): Build => ({
  id: b.id, revisionId: b.revisionId, boardRevision: b.boardRevision, status: b.status, error: b.error, errorCode: b.errorCode, lastBuilt: b.lastBuilt, restartEngine: b.restartEngine, folderNotShared: b.folderNotShared, flashPlan: b.flashPlan, startedAt: b.startedAt, finishedAt: b.finishedAt, logTail: b.logTail,
});

const toFlash = (f: FlashView): Flash => ({
  id: f.id, buildId: f.buildId, status: f.status, error: f.error, startedAt: f.startedAt, finishedAt: f.finishedAt,
  instruction: f.instruction, note: f.note, verified: f.verified, logTail: f.logTail,
  errorCode: f.errorCode, instructionCode: f.instructionCode, cancellable: f.cancellable, checkable: f.checkable,
});

/** Turns the app's typed errors into the status and code the browser acts on; anything else stays a 500. */
async function translate<T>(fn: () => Promise<T> | T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof NotFoundError) throw new EditorError(404, "not_found", err.message);
    if (err instanceof StaleBaseError) throw new EditorError(409, "stale_base", err.message);
    if (err instanceof ValidationFailedError) {
      const parsed = ValidationResultSchema.safeParse(err.details);
      throw new EditorError(409, "validation_failed", err.message, parsed.success ? parsed.data : undefined);
    }
    // Before UsageError, which it extends: the page offers to install the tool rather than showing the sentence (D-489).
    if (err instanceof FlashToolMissingError) throw new EditorError(409, "flash_tool_missing", err.message);
    // Only this code asks which board revision to build for (R2-01); any other usage error is a sentence the page shows.
    if (err instanceof BoardRevisionNeededError) throw new EditorError(400, "board_revision_needed", err.message);
    if (err instanceof FlashNotCancellableError) throw new EditorError(409, err.why === "writing" ? "flash_writing" : "flash_finished", err.message);
    if (err instanceof BuildNotCancellableError) throw new EditorError(409, "build_finished", err.message);
    // Before UsageError, which it extends: flashing again fails the same way, so the page offers Build again (R8-12).
    if (err instanceof BuildFileGoneError) throw new EditorError(409, "build_file_gone", err.message);
    // Before UsageError, which it extends: the page offers Restore, or Import it as that board's config (R6-08, R6-18).
    if (err instanceof BoardRefusal) throw new EditorError(400, err.code, err.message, undefined, err.board);
    // Before UsageError, which it extends: a proposal applied or set aside elsewhere, apart from any other refusal (R6-06).
    if (err instanceof NotOpenError) throw new EditorError(400, "not_open", err.message);
    if (err instanceof UsageError) throw new EditorError(400, "usage", err.message);
    throw err;
  }
}

/** Reads that find nothing are null, which the server turns into 404. */
async function orNull<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof NotFoundError) return null;
    throw err;
  }
}

/**
 * `flash` carries what a flash needs beyond the build: tests point `volumesRoot` at a temporary directory and shorten the wait.
 * `karabinerApp` says whether Karabiner-Elements is installed, for a Karabiner import's Open button (R12-07); tests describe it.
 */
export function appEditorBackend(app: App, flash: Pick<FlashOptions, "volumesRoot" | "bootloaderWaitMs" | "handsFree"> = {}, onApplied?: () => void, reveal: RevealDeps = {}, karabinerApp: () => boolean = karabinerAppInstalled, platform: NodeJS.Platform = process.platform): EditorBackend {
  // Keyboard sync wakes at once on an Apply instead of at its next look; it would see the new head either way (it reads the database).
  const applied = <T>(value: T): T => {
    onApplied?.();
    return value;
  };
  return {
    check: (ref, request) => translate(() => checkChange(app, ref, request)),
    parseBinding: (ref, request) => translate(() => parseBindingExpression(app, ref, request)),
    apply: (ref, request) => translate(() => applied(applyOps(app, ref, request))),
    applyChangeSet: (changeSetId) => translate(() => applied(applyChange(app, changeSetId))),
    undo: (ref, request) => translate(() => applied({ revisionId: undo(app, ref, { revisionId: request.revisionId, ...(request.to === undefined ? {} : { to: request.to }) }).revision.id })),
    markOpened: (ref) => translate(() => markOpened(app, ref)),
    upgrade: (ref) => translate(() => {
      const out = upgradeLayout(app, ref);
      if (out.changed) applied(undefined);
      return { changed: out.changed, message: out.message, revisionId: out.changed ? out.revisionId : null };
    }),
    revisions: async (ref) => translate(() => {
      const rows = listRevisions(app, ref);
      return rows.map((r, index) => ({ id: r.id, parentId: r.parentId, origin: r.origin, summary: r.summary, createdAt: r.createdAt, isHead: index === 0 }));
    }),
    exportBuildLayout: (code) => translate(() => {
      const { layoutId, revisionId } = layoutForBuild(app, code);
      return layoutExportDocument(app, layoutId, revisionId);
    }),
    exportLayout: (ref, revisionId) => translate(() => layoutExportDocument(app, ref, revisionId)),
    boards: async () => listBoardDefinitions().map((b) => ({
      id: b.definition.id, name: b.definition.name, vendor: b.definition.vendor, firmware: b.definition.firmware, keyCount: b.definition.keyCount, importers: b.definition.importers,
      ...keymapFileOf(b.definition),
      layoutOnly: b.definition.revisions.length > 0 && b.definition.revisions.every(r => r.layoutOnly),
      keys: b.geometry.keys, display: b.definition.display, hands: b.definition.hands, fingers: b.definition.fingers, rows: b.definition.rows,
      ...(b.definition.firmware === "kanata" && platform !== "darwin" ? { needsMac: true } : {}),
    })),
    importUpload: (request) =>
      translate(async () => {
        const out = await importUpload(app, request);
        return { layoutId: out.layoutId, revisionId: out.revisionId, name: out.name, layers: out.report.layers, keysPerLayer: out.report.keysPerLayer, warnings: out.report.warnings,
          ...(out.report.karabinerEdit === undefined ? {} : { karabinerEdit: { ...out.report.karabinerEdit, appInstalled: karabinerApp() } }) };
      }),
    startBuild: (ref, request) =>
      translate(async () =>
        toBuild(await startBuild(app, ref, {
          revisionId: request.revisionId,
          ...(request.boardRevision === undefined ? {} : { boardRevision: request.boardRevision }),
        })),
      ),
    getBuild: async (id) => orNull(async () => toBuild(await getBuild(app, id))),
    startFlash: (buildId) => translate(async () => toFlash(await startFlash(app, { buildId, ...flash }))),
    getFlash: async (id) => orNull(async () => toFlash(await getFlash(app, id))),
    buildArtifact: async (id) => orNull(async () => buildArtifact(app, id)),
    revealBuild: (id) => translate(() => revealBuildArtifact(app, id, reveal)),
    cancelFlash: (id) => translate(async () => toFlash(await cancelFlash(app, id))),
    cancelBuild: (id) => translate(async () => toBuild(await cancelBuild(app, id))),
    checkFlash: (id) => translate(async () => {
      const checked = await checkFlashAgain(app, id, flash.handsFree === undefined ? {} : { handsFree: flash.handsFree });
      return { flash: toFlash(checked.flash), found: checked.found };
    }),
    fittingRevision: (ref) => translate(() => {
      const row = lastFittingRevision(app, ref);
      return row === null ? null : { id: row.id, summary: row.summary, createdAt: row.createdAt };
    }),
  };
}
