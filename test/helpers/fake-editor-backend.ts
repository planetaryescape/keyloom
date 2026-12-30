// An in-memory EditorBackend and LayoutSource for the dev harness and the server tests. It handles
// only setBinding, checks only what the editor UI can get wrong, and times builds and flashes from
// the clock, so a reader polling it sees the same progression a real build would show.
import { DISK_FULL_MESSAGE } from "../../src/firmware/toolchain/build-failure.ts";
import {
  KEYCODES,
} from "../../src/layout/keycodes.ts";
import type { ApplyRequest, ApplyResponse, BoardChoice, Build, FittingRevisionResponse, FlashCheckResponse, ImportResponse, LayoutExportDocument, RevisionEntry, ParseBindingRequest, ParseBindingResponse, BuildRequest, CheckRequest, Flash, FlashPlan, LayoutDetail, RevisionInfo, UndoRequest, UndoResponse } from "../../src/api/http.ts";
import type { Binding, Layout } from "../../src/layout/schema.ts";
import { buildLayoutExportDocument } from "../../src/layout/export-document.ts";
import type { ChangeOp, Slot } from "../../src/layout/change.ts";
import { applyOps } from "../../src/layout/apply-ops.ts";
import { EditorError, type EditorBackend } from "../../src/server/editor-backend.ts";
import type { LayoutSource } from "../../src/server/layout-source.ts";
import type { Issue, ValidationResult } from "../../src/validation/result.ts";

export interface FakeOptions {
  /** Hold a build or flash phase across real HTTP requests without a wall-clock race. */
  now?: () => number;
  buildMs?: number;
  /** How long the flash waits for the reset button, then writes for the same time again. */
  flashStepMs?: number;
  failBuild?: boolean;
  failFlash?: boolean;
  /** Answer 400 usage to a build with no boardRevision, as the real backend does with no keyboard connected. */
  needsBoardRevision?: boolean;
  /** Fail the build because Docker is missing, with its code (D-488), instead of a compiler error. */
  failBuildDocker?: boolean;
  /** Fail the build with a compile error that repeats every time, coded, naming the newest earlier revision as the last that built (R5-02). */
  failBuildCompile?: boolean;
  /** Fail builds as a stale Colima mount (R6-09) until `staleMount` is set false, as a forced engine restart does in the dev editor. */
  failBuildStale?: boolean;
  /** Fail builds because Docker's disk is full (R8-04) until `diskFull` is set false, as freeing Docker's build cache does in the dev editor. */
  failBuildDisk?: boolean;
  /** The engine a stale-mount build names as the one keyloom can restart (R6-09); Colima by default, null for none (a Linux engine, R12-06). */
  restartEngine?: string | null;
  /** Fail every build because the engine doesn't share the build folder, naming that engine, or null when it can't tell (R7-02). */
  failBuildFolder?: { engine: string | null } | null;
  /** What a flash of the build will need (D-489, D-490); Zapp installed by default. */
  flashPlan?: FlashPlan;
  /** How a flash that isn't failed ends (D-501): verified by default, written but not confirmed, or refused by Files and Folders. */
  flashResult?: "verified" | "unverified" | "permission_files_and_folders";
  /** The flash waits for the reset key because macOS refused Input Monitoring (D-501). */
  flashInputMonitoring?: boolean;
  /** What Check the keyboard again finds (D-501). */
  checkFinds?: FlashCheckResponse["found"];
}

type Revision = RevisionInfo & { document: Layout };

/** A proposal the fake chat backend stored, applied by id like a real change set. */
export interface StoredProposal {
  id: string;
  baseRevisionId: string;
  ops: ChangeOp[];
  summary: string;
  /** Proposals from one agent turn; applying one supersedes the rest. */
  group: string;
  status: "proposed" | "applied" | "rejected" | "superseded";
}

const BUILD_LOG: readonly (readonly [number, string])[] = [
  [0, "docker: using image zsa/qmk_modern:latest"],
  [0.05, "Compiling keymap for zsa/moonlander"],
  [0.15, "[1/6] Generating keymap.c"],
  [0.25, "[2/6] Compiling quantum/keymap_common.c"],
  [0.4, "[3/6] Compiling quantum/process_keycode/process_combo.c"],
  [0.55, "[4/6] Compiling keyboards/zsa/moonlander/moonlander.c"],
  [0.7, "[5/6] Compiling keyboards/zsa/moonlander/keymaps/keyloom/keymap.c"],
  [0.85, "[6/6] Linking zsa_moonlander_keyloom.elf"],
  [0.95, "Copying zsa_moonlander_keyloom.bin to the build folder"],
];

const FLASH_LOG: readonly string[] = [
  "zapp: looking for a Moonlander in bootloader mode",
  "zapp: found a Moonlander bootloader",
  "zapp: erasing flash",
  "zapp: writing 51.3 kB",
  "zapp: verifying",
];

const STALE_MOUNT_ERROR = "Docker still sees an old or missing copy of keymap.c after 30 s, so the build would not use what keyloom wrote. This is a stale shared folder (Colima's sshfs mount); restart it with `colima restart`, or move XDG_CACHE_HOME to a folder it shares reliably, then build again.";

const FOLDER = "/Volumes/Cache/keyloom/build/zsa-moonlander";
const FOLDER_ERROR = `Docker can't see ${FOLDER}. Allow that folder under Docker Desktop's Settings > Resources > File sharing, or set XDG_CACHE_HOME to a folder it can see.`;

const DISK_ERROR = DISK_FULL_MESSAGE;

export class FakeEditor implements EditorBackend {
  /** The pretend stale mount `failBuildStale` fails on; a forced restart in the dev editor clears it. */
  staleMount = true;
  /** The pretend full disk `failBuildDisk` fails on; freeing Docker's build cache in the dev editor clears it. */
  diskFull = true;
  private history: Revision[];
  private counter = 0;
  // `stale` is read once, when the build starts: a restart clears the mount for later builds, never a finished build's result.
  private readonly builds = new Map<string, { build: Build; revisionId: string; stale: boolean; disk?: boolean; cancelledAt?: number }>();
  private readonly flashes = new Map<string, { flash: Flash; startedAt: number; cancelledAt?: number; checkedAt?: number }>();
  private readonly options: Required<FakeOptions>;
  private readonly proposals = new Map<string, StoredProposal>();

  constructor(
    private readonly base: LayoutDetail,
    options: FakeOptions = {},
  ) {
    this.options = {
      now: () => Date.now(),
      buildMs: 10_000, flashStepMs: 5_000, failBuild: false, failFlash: false, needsBoardRevision: false, failBuildDocker: false, failBuildCompile: false, failBuildStale: false, failBuildDisk: false,
      restartEngine: "Colima", failBuildFolder: null, flashResult: "verified", flashInputMonitoring: false, checkFinds: "this_build",
      flashPlan: { manual: null, tool: { name: "zapp", installed: true, canInstall: true, url: "https://github.com/zsa/zapp" }, canReveal: true },
      ...options,
    };
    this.history = [{ ...base.revision, document: structuredClone(base.document) }];
  }

  private get head(): Revision {
    return this.history[this.history.length - 1] as Revision;
  }

  /** The read side, so one object serves both interfaces. */
  source(id = "moonlander-daily", name = "Daily driver"): LayoutSource {
    return {
      list: async () => [
        {
          id,
          name,
          boardId: this.base.board.id,
          createdAt: this.base.revision.createdAt,
          updatedAt: this.head.createdAt,
          revisionId: this.head.id,
        },
      ],
      get: async (ref) => (ref === id ? this.detail() : null),
    };
  }

  detail(): LayoutDetail {
    const { document, ...revision } = this.head;
    return { ...this.base, revision, document: structuredClone(document) };
  }

  // The fake knows one spelling: everything else is kept as written, which is all the routes need to be exercised.
  async parseBinding(_ref: string, request: ParseBindingRequest): Promise<ParseBindingResponse> {
    const text = request.expression.trim();
    if (text === "") return { ok: false, message: "Type an expression." };
    return { ok: true, native: true, binding: { kind: "native", firmware: "qmk", source: text, label: text.slice(0, 6) } };
  }

  async check(_ref: string, request: CheckRequest): Promise<ValidationResult> {
    return this.validate(request);
  }

  async apply(_ref: string, request: ApplyRequest): Promise<ApplyResponse> {
    if (request.baseRevisionId !== this.head.id) {
      throw new EditorError(409, "stale_base", "The layout changed since you opened it.");
    }
    const validation = this.validate(request);
    if (!validation.ok) {
      throw new EditorError(409, "invalid_ops", validation.errors[0]?.message ?? "Invalid change.", validation);
    }
    const document = structuredClone(this.head.document);
    for (const op of request.ops) {
      if (op.op === "setBinding") document.layers.find((l) => l.id === op.at.layerId)!.bindings[op.at.position] = op.binding;
    }
    const revision = this.push("editor", request.summary, document);
    return { revisionId: revision.id, changeSetId: `cs_${++this.counter}`, validation, decisionId: null };
  }

  /** Stores a proposal against the current head, as the real agent's propose_changes does. */
  storeProposal(ops: ChangeOp[], summary: string, group: string): StoredProposal {
    const proposal: StoredProposal = { id: `cs_${++this.counter}`, baseRevisionId: this.head.id, ops, summary, group, status: "proposed" };
    this.proposals.set(proposal.id, proposal);
    return proposal;
  }

  proposalStatus(id: string): StoredProposal["status"] | undefined {
    return this.proposals.get(id)?.status;
  }

  async applyChangeSet(changeSetId: string): Promise<ApplyResponse> {
    const proposal = this.proposals.get(changeSetId);
    if (proposal === undefined) throw new EditorError(404, "not_found", `No change set "${changeSetId}".`);
    if (proposal.status !== "proposed") throw new EditorError(400, "not_open", `Change set ${proposal.id} is ${proposal.status}, not proposed.`);
    if (proposal.baseRevisionId !== this.head.id) {
      throw new EditorError(409, "stale_base", "The layout changed since this was proposed. Ask for it again.");
    }
    const applied = applyOps(this.head.document, proposal.ops);
    if (!applied.ok) throw new EditorError(409, "validation_failed", applied.error.message);
    const revision = this.push("agent", proposal.summary, structuredClone(applied.layout));
    proposal.status = "applied";
    for (const other of this.proposals.values()) {
      if (other.group === proposal.group && other.id !== proposal.id && other.status === "proposed") other.status = "superseded";
    }
    return { revisionId: revision.id, changeSetId: proposal.id, validation: { ok: true, errors: [], warnings: [], diff: { changed: [], displaced: [], dropped: [], relearnCount: 0, retuned: [], reminders: [] } }, decisionId: null };
  }

  async revisions(): Promise<RevisionEntry[]> {
    return [...this.history].reverse().map((r) => ({ id: r.id, parentId: r.parentId, origin: r.origin, summary: r.summary, createdAt: r.createdAt, isHead: r.id === this.head.id }));
  }

  async exportBuildLayout(code: string): Promise<LayoutExportDocument> {
    const [built] = this.history;
    if (code !== "123456ABCDEF" || !built) throw new EditorError(404, "not_found", "No matching build.");
    return this.exportLayout("moonlander-daily", built.id);
  }

  async exportLayout(_ref: string, revisionId?: string): Promise<LayoutExportDocument> {
    const revision = revisionId === undefined ? this.head : this.history.find((r) => r.id === revisionId);
    if (revision === undefined) throw new EditorError(404, "not_found", "No such revision.");
    return buildLayoutExportDocument({ name: "Daily driver", revisionId: revision.id, layout: structuredClone(revision.document) });
  }

  readonly opened: string[] = [];
  async markOpened(ref: string): Promise<void> {
    this.opened.push(ref);
  }

  async boards(): Promise<BoardChoice[]> {
    return [
      { id: "zsa/moonlander", name: "Moonlander", vendor: "ZSA", firmware: "qmk", keyCount: 72, importers: ["oryx-source"] },
      { id: "moergo/glove80", name: "Glove80", vendor: "MoErgo", firmware: "zmk", keyCount: 80, importers: ["zmk-layout-editor-keymap"] },
      { id: "foostan/corne", name: "Corne", vendor: "foostan", firmware: "zmk", keyCount: 42, importers: ["zmk-keymap"], keymapFile: "config/corne.keymap" },
    ];
  }

  async importUpload(request: { board: string; filename: string }): Promise<ImportResponse> {
    if (!/\.(zip|keymap)$/i.test(request.filename)) throw new EditorError(400, "usage", `${request.filename} is not a .zip or a .keymap file`);
    return { layoutId: "lay_imported", revisionId: "rev_imported", name: request.filename.replace(/\.\w+$/, ""), layers: 4, keysPerLayer: 72, warnings: [] };
  }

  async upgrade(): Promise<{ changed: boolean; message: string; revisionId: string | null }> {
    return { changed: false, message: "Nothing to update.", revisionId: null };
  }

  async undo(_ref: string, request: UndoRequest): Promise<UndoResponse> {
    if (request.revisionId !== this.head.id) {
      throw new EditorError(409, "stale_head", "The layout changed since you opened it.");
    }
    if (request.to !== undefined) {
      const target = this.history.find((r) => r.id === request.to);
      if (target === undefined) throw new EditorError(404, "not_found", "No such revision.");
      return { revisionId: this.push("undo", `Back to: ${target.summary}`, structuredClone(target.document)).id };
    }
    const parent = this.history.find((r) => r.id === this.head.parentId);
    if (parent === undefined) throw new EditorError(409, "not_undoable", "There is nothing to undo.");
    const revision = this.push("undo", `Undid: ${this.head.summary}`, structuredClone(parent.document));
    return { revisionId: revision.id };
  }

  async startBuild(_ref: string, request: BuildRequest): Promise<Build> {
    if (this.options.needsBoardRevision && request.boardRevision === undefined) {
      throw new EditorError(400, "board_revision_needed", "No Moonlander is connected, so keyloom can't tell which revision to build for. Choose Rev A or Rev B.");
    }
    if (!this.history.some((r) => r.id === request.revisionId)) {
      throw new EditorError(404, "not_found", "No such revision.");
    }
    const id = `build_${++this.counter}`;
    const stale = this.options.failBuildStale === true && this.staleMount;
    const disk = this.options.failBuildDisk === true && this.diskFull;
    const build = this.progressBuild(id, request.revisionId, this.options.now(), stale, disk);
    this.builds.set(id, { build, revisionId: request.revisionId, stale, disk });
    return build;
  }

  async getBuild(id: string): Promise<Build | null> {
    const entry = this.builds.get(id);
    if (entry === undefined) return null;
    if (entry.cancelledAt !== undefined) {
      return { ...this.progressBuild(id, entry.revisionId, entry.build.startedAt, entry.stale, entry.disk === true), status: "failed", error: "Build stopped.", errorCode: "cancelled", finishedAt: entry.cancelledAt };
    }
    return this.progressBuild(id, entry.revisionId, entry.build.startedAt, entry.stale, entry.disk === true);
  }

  /** Stops a running build (R3-10); a finished one is refused like the real backend refuses it. */
  async cancelBuild(id: string): Promise<Build> {
    const build = await this.getBuild(id);
    const entry = this.builds.get(id);
    if (build === null || entry === undefined) throw new EditorError(404, "not_found", "No such build.");
    if (build.status !== "running") throw new EditorError(409, "build_finished", "The build has already finished.");
    entry.cancelledAt = this.options.now();
    const stopped = await this.getBuild(id);
    if (stopped === null) throw new EditorError(404, "not_found", "No such build.");
    return stopped;
  }

  async startFlash(buildId: string): Promise<Flash> {
    const build = await this.getBuild(buildId);
    if (build === null) throw new EditorError(404, "not_found", "No such build.");
    if (build.status !== "succeeded") throw new EditorError(409, "build_not_ready", "Only a finished build can be flashed.");
    const id = `flash_${++this.counter}`;
    const startedAt = this.options.now();
    this.flashes.set(id, { flash: this.progressFlash(id, buildId, startedAt), startedAt });
    return this.progressFlash(id, buildId, startedAt);
  }

  async getFlash(id: string): Promise<Flash | null> {
    const entry = this.flashes.get(id);
    return entry === undefined ? null : this.progressFlash(id, entry.flash.buildId, entry.startedAt);
  }

  async cancelFlash(id: string): Promise<Flash> {
    const flash = await this.getFlash(id);
    const entry = this.flashes.get(id);
    if (flash === null || entry === undefined) throw new EditorError(404, "not_found", "No such flash.");
    if (flash.status === "writing") throw new EditorError(409, "flash_writing", "The flash is writing; it finishes.");
    if (flash.status !== "waiting_for_bootloader") throw new EditorError(409, "flash_finished", "The flash isn't waiting any more.");
    entry.cancelledAt = this.options.now();
    return this.progressFlash(id, flash.buildId, entry.startedAt);
  }

  /** How many times Check the keyboard again ran, so a test can see it never started a build or a flash. */
  checks = 0;
  buildCount(): number {
    return this.builds.size;
  }
  flashCount(): number {
    return this.flashes.size;
  }

  async checkFlash(id: string): Promise<FlashCheckResponse> {
    const flash = await this.getFlash(id);
    const entry = this.flashes.get(id);
    if (flash === null || entry === undefined) throw new EditorError(404, "not_found", "No such flash.");
    if (flash.status !== "succeeded") throw new EditorError(400, "usage", "Only a finished flash can be checked again.");
    this.checks++;
    if (this.options.checkFinds === "this_build") entry.checkedAt = this.options.now();
    return { flash: this.progressFlash(id, flash.buildId, entry.startedAt), found: this.options.checkFinds };
  }

  async fittingRevision(_ref: string): Promise<FittingRevisionResponse["revision"]> {
    const before = this.history.find((r) => r.id === this.head.parentId);
    return before === undefined ? null : { id: before.id, summary: before.summary, createdAt: before.createdAt };
  }

  /** The reveals asked for, so a test can see one happened without opening Finder. */
  readonly revealed: string[] = [];

  async buildArtifact(id: string): Promise<{ path: string; filename: string } | null> {
    const build = await this.getBuild(id);
    if (build?.status !== "succeeded") return null;
    // The fake has no real build, so the download is this source file standing in for firmware.
    return { path: import.meta.path, filename: `keyloom-zsa-moonlander-${id}.bin` };
  }

  async revealBuild(id: string): Promise<void> {
    if ((await this.getBuild(id))?.status !== "succeeded") throw new EditorError(404, "not_found", "No such build.");
    this.revealed.push(id);
  }

  private push(origin: RevisionInfo["origin"], summary: string, document: Layout): Revision {
    const revision: Revision = {
      id: `rev_${++this.counter}`,
      parentId: this.head.id,
      origin,
      summary,
      createdAt: this.options.now(),
      undoable: true,
      document,
    };
    this.history.push(revision);
    return revision;
  }

  private validate(request: CheckRequest): ValidationResult {
    const errors: Issue[] = [];
    const warnings: Issue[] = [];
    const changed: Slot[] = [];
    const document = this.head.document;
    for (const op of request.ops) {
      if (op.op !== "setBinding") {
        errors.push({ code: "unsupported", message: `The dev backend does not handle ${op.op}.` });
        continue;
      }
      const layer = document.layers.find((l) => l.id === op.at.layerId);
      const slots = [op.at];
      if (layer === undefined || op.at.position >= layer.bindings.length) {
        errors.push({ code: "unknown_slot", message: "That key does not exist on this layer.", slots });
        continue;
      }
      changed.push(op.at);
      errors.push(...this.bindingErrors(op.binding, document, op.at));
      const before = layer.bindings[op.at.position] as Binding;
      const others = layer.bindings.filter((b, i) => i !== op.at.position && b.kind === "key" && b.code === "ESCAPE");
      if (before.kind === "key" && before.code === "ESCAPE" && others.length === 0 && !(op.binding.kind === "key" && op.binding.code === "ESCAPE")) {
        warnings.push({ code: "unreachable_key", message: `Nothing on ${layer.name} sends Escape any more.`, slots });
      }
    }
    return {
      ok: errors.length === 0,
      errors,
      warnings,
      diff: { changed, displaced: [], dropped: [], relearnCount: changed.length, retuned: [], reminders: [] },
    };
  }

  private bindingErrors(binding: Binding, document: Layout, at: Slot): Issue[] {
    const slots = [at];
    const known = (code: string) => KEYCODES.some((k) => k.name === code);
    switch (binding.kind) {
      case "key":
        return known(binding.code) ? [] : [{ code: "unknown_keycode", message: `${binding.code} is not a key keyloom knows.`, slots }];
      case "holdTap": {
        const issues: Issue[] = [];
        if (!known(binding.tap.code)) issues.push({ code: "unknown_keycode", message: `${binding.tap.code} is not a key keyloom knows.`, slots });
        if (!document.holdTapProfiles.some((p) => p.id === binding.profileId)) {
          issues.push({ code: "unknown_profile", message: `There is no hold-tap profile ${binding.profileId}.`, slots });
        }
        if ("layerId" in binding.hold && !document.layers.some((l) => l.id === (binding.hold as { layerId: string }).layerId)) {
          issues.push({ code: "unknown_layer", message: "The hold layer does not exist.", slots });
        }
        return issues;
      }
      case "layer":
        if (!document.layers.some((l) => l.id === binding.layerId)) return [{ code: "unknown_layer", message: "That layer does not exist.", slots }];
        if (binding.layerId === at.layerId && binding.action === "momentary") {
          return [{ code: "layer_self_reference", message: "A key on this layer can't hold this same layer: you would never be able to release it.", slots }];
        }
        return [];
      case "macro":
        return document.macros.some((m) => m.id === binding.macroId) ? [] : [{ code: "unknown_macro", message: "That macro does not exist.", slots }];
      default:
        return [];
    }
  }

  /** The revision before `revisionId`, standing in for the last one that built. */
  private lastBuiltBefore(revisionId: string): { revisionId: string; summary: string } | null {
    const parentId = this.history.find((r) => r.id === revisionId)?.parentId;
    const parent = parentId === undefined || parentId === null ? undefined : this.history.find((r) => r.id === parentId);
    return parent === undefined ? null : { revisionId: parent.id, summary: parent.summary };
  }

  private progressBuild(id: string, revisionId: string, startedAt: number, stale: boolean, disk = false): Build {
    const { buildMs, failBuildDocker, failBuildCompile } = this.options;
    const folder = this.options.failBuildFolder;
    const failBuild = this.options.failBuild || failBuildDocker || failBuildCompile === true || stale || disk || folder !== null;
    const elapsed = this.options.now() - startedAt;
    const endsAt = failBuild ? buildMs * 0.7 : buildMs;
    const done = elapsed >= endsAt;
    const progress = Math.min(1, elapsed / buildMs);
    const lines = BUILD_LOG.filter(([at]) => at <= progress).map(([, line]) => line);
    if (done && disk) lines.push("cp: write error: No space left on device", `keyloom: build failed: ${DISK_ERROR}`);
    else if (done && failBuild) {
      lines.push("keymap.c:212:5: error: 'LAYER_9' undeclared (first use in this function)", "make: *** [Makefile:410: keymap.o] Error 1");
    }
    if (done && !failBuild) lines.push("Build finished: zsa_moonlander_keyloom.bin");
    return {
      id,
      revisionId,
      status: !done ? "running" : failBuild ? "failed" : "succeeded",
      error: done && failBuild ? (disk ? DISK_ERROR : folder !== null ? FOLDER_ERROR : stale ? STALE_MOUNT_ERROR : failBuildDocker ? "Docker is not on this computer." : failBuildCompile ? "The generated firmware doesn't compile: layer-0, position 30: 'LAYER_9' undeclared (first use in this function)" : "The compiler stopped with an error. The last lines of the log say where.") : null,
      errorCode: done && disk ? "disk_full" : done && folder !== null ? "folder_not_shared" : done && failBuildDocker ? "docker_unavailable" : done && failBuildCompile ? "compile_error" : done && stale ? "stale_mount" : null,
      ...(done && stale ? { restartEngine: this.options.restartEngine } : {}),
      ...(done && folder !== null ? { folderNotShared: { folder: FOLDER, engine: folder.engine } } : {}),
      ...(done && failBuildCompile ? { lastBuilt: this.lastBuiltBefore(revisionId) } : {}),
      flashPlan: this.options.flashPlan,
      startedAt,
      finishedAt: done ? startedAt + endsAt : null,
      logTail: lines.slice(-12),
    };
  }

  private progressFlash(id: string, buildId: string, startedAt: number): Flash {
    const { flashStepMs, failFlash, flashResult, flashInputMonitoring } = this.options;
    const entry = this.flashes.get(id);
    if (entry?.cancelledAt !== undefined) {
      return {
        id, buildId, status: "failed", error: "Cancelled. Nothing was flashed.", startedAt, finishedAt: entry.cancelledAt, instruction: null, note: null, verified: false,
        logTail: [FLASH_LOG[0] as string, "keyloom: Cancelled. Nothing was flashed."], errorCode: "cancelled", instructionCode: null, cancellable: false, checkable: false,
      };
    }
    if (flashResult === "permission_files_and_folders" && this.options.now() - startedAt >= flashStepMs * 1.5) {
      return {
        id, buildId, status: "failed", startedAt, finishedAt: startedAt + flashStepMs * 1.5, instruction: null, note: null, verified: false, cancellable: false, checkable: false,
        error: "Copying to /Volumes/GLV80RHBOOT/glove80.uf2 failed: EACCES: permission denied. The right half was not flashed. keyloom wasn't allowed to write to the drive. On macOS, give the app running keyloom access to removable volumes in System Settings > Privacy & Security > Files & Folders, then flash again.",
        errorCode: "permission_files_and_folders", instructionCode: null, logTail: ["keyloom: GLV80RHBOOT is mounted at /Volumes/GLV80RHBOOT; writing", "keyloom: Copying failed: EACCES"],
      };
    }
    const elapsed = this.options.now() - startedAt;
    const writing = elapsed >= flashStepMs;
    const writeEnd = flashStepMs * 2;
    const failed = failFlash && elapsed >= flashStepMs * 1.5;
    const succeeded = !failFlash && elapsed >= writeEnd;
    const status: Flash["status"] = failed ? "failed" : succeeded ? "succeeded" : writing ? "writing" : "waiting_for_bootloader";
    const lines = FLASH_LOG.slice(0, status === "waiting_for_bootloader" ? 1 : writing ? Math.min(FLASH_LOG.length, 3 + Math.floor((elapsed - flashStepMs) / (flashStepMs / 2))) : 1);
    if (succeeded) lines.push("zapp: done. The keyboard is restarting");
    const confirmed = succeeded && (flashResult === "verified" || entry?.checkedAt !== undefined);
    if (failed) lines.push("zapp: write failed at 38%: device disconnected");
    return {
      id,
      buildId,
      status,
      error: failed ? "The keyboard disconnected while keyloom was writing. Plug it in again and press the reset button to retry." : null,
      startedAt,
      finishedAt: failed ? startedAt + flashStepMs * 1.5 : succeeded ? startedAt + writeEnd : null,
      instruction: status !== "waiting_for_bootloader" ? null : flashInputMonitoring
        ? "macOS didn't let keyloom restart the keyboard by itself. Press the reset button on the Moonlander (the small hole on its back; use a paperclip), or press its Reset key if the layout has one. keyloom waits 2 minutes."
        : "Press the reset button on the Moonlander.",
      note: confirmed ? `Verified: the keyboard is running build ${buildId}.` : null,
      verified: confirmed,
      logTail: lines,
      errorCode: null,
      instructionCode: status === "waiting_for_bootloader" && flashInputMonitoring ? "permission_input_monitoring" : null,
      cancellable: status === "waiting_for_bootloader",
      checkable: succeeded && !confirmed,
    };
  }
}
