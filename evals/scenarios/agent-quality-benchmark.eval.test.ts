import { describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defaultAgentModel } from "../../src/app/chat-model.ts";
import { listChanges } from "../../src/app/changes.ts";
import { applyOps, getLayout, importLayout, openApp, sendMessage } from "../../src/app/index.ts";
import { createReview, runReviewAi } from "../../src/app/review.ts";
import { getBoard } from "../../src/boards/registry.ts";
import type { Analysis } from "../../src/lab/analyse.ts";
import { applyOps as applyLayoutOps } from "../../src/layout/apply-ops.ts";
import type { Binding, Layout } from "../../src/layout/schema.ts";
import { createLayout } from "../../src/persistence/layouts.ts";
import { insertTypingSession, saveAnalysis } from "../../src/persistence/typing-sessions.ts";
import { analyseErgonomics } from "../../src/validation/ergonomics.ts";
import { reviewChecks } from "../../src/validation/review-checks.ts";
import { FIXTURE_DIR } from "../../test/helpers/board.ts";
import { tempDir } from "../../test/helpers/tmp.ts";
import { evalProvider, live, namesNoKeyNumbers } from "../provider.ts";

const k = (code: string): Binding => ({ kind: "key", code });
const mod = (m: "LSFT" | "RSFT" | "LCTL" | "RCTL" | "LALT" | "LGUI" | "RGUI"): Binding => ({ kind: "modifier", mods: [m] });
const ht = (code: string, m: "LSFT" | "RSFT" | "LCTL" | "RCTL" | "LALT" | "LGUI" | "RGUI"): Binding => ({
  kind: "holdTap", tap: { code }, hold: { mods: [m] }, profileId: "hrm",
});
const none: Binding = { kind: "none" };

function corneBase(overrides: Partial<Record<number, Binding>> = {}): Layout {
  const corne = getBoard("foostan/corne").definition;
  const bindings: Binding[] = Array.from({ length: corne.keyCount }, () => none);
  const placements: Array<[number, Binding]> = [
    [0, k("TAB")], [1, k("Q")], [2, k("W")], [3, k("E")], [4, k("R")], [5, k("T")],
    [6, k("Y")], [7, k("U")], [8, k("I")], [9, k("O")], [10, k("P")], [11, k("BACKSPACE")],
    [12, k("ESCAPE")], [13, k("A")], [14, k("S")], [15, k("D")], [16, k("F")], [17, k("G")],
    [18, k("H")], [19, k("J")], [20, k("K")], [21, k("L")], [22, k("SEMICOLON")], [23, k("QUOTE")],
    [24, mod("LSFT")], [25, k("Z")], [26, k("X")], [27, k("C")], [28, k("V")], [29, k("B")],
    [30, k("N")], [31, k("M")], [32, k("COMMA")], [33, k("DOT")], [34, k("SLASH")], [35, mod("RSFT")],
    [36, mod("LGUI")], [37, mod("LCTL")], [38, k("SPACE")],
    [39, k("ENTER")], [40, mod("RCTL")], [41, mod("RGUI")],
  ];
  for (const [pos, binding] of placements) bindings[pos] = binding;
  for (const [pos, binding] of Object.entries(overrides)) {
    if (binding !== undefined) bindings[Number(pos)] = binding;
  }
  return {
    schemaVersion: 1,
    boardId: "foostan/corne",
    firmware: "zmk",
    layers: [{ id: "layer-0", name: "Base", bindings }],
    combos: [],
    macros: [],
    tapDances: [],
    conditionalLayers: [],
    holdTapProfiles: [{ id: "hrm", name: "HRM", firmware: "zmk", options: { flavor: "balanced", "tapping-term-ms": 200 } }],
    settings: [],
    passthrough: [],
  };
}

function fakeAnalysis(counts: Analysis["counts"]): Analysis & { proposals: [] } {
  return {
    schemaVersion: 1,
    presses: 80,
    durationMs: 22_000,
    counts,
    differences: [],
    findings: [],
    stats: { presses: 80, errors: 0, interKey: { n: 0, median: 0, p90: 0 }, fingers: [], sameFinger: [], rolls: [], holds: [] },
    suggestions: [],
    emulatorRuns: 1,
    coarseSearch: false,
    notes: [],
    proposals: [],
  };
}

const evalModel = process.env.KEYLOOM_EVAL_MODEL?.trim() || undefined;
const evalChoice = { provider: evalProvider, ...(evalModel ? { model: evalModel } : {}) };

function writeReport(name: string, payload: Record<string, unknown>): void {
  const dir = join(import.meta.dir, "../reports");
  mkdirSync(dir, { recursive: true });
  const slug = (evalModel ?? "default").replaceAll("/", "-");
  writeFileSync(join(dir, `${new Date().toISOString().replaceAll(":", "-")}-${evalProvider}-${slug}-benchmark-${name}.json`), JSON.stringify(payload, null, 2));
}

describe.skipIf(!live)("live agent quality benchmark", () => {
  test("broken Corne missing Enter and Q produces a verified fix with zero key numbers", async () => {
    const dir = tempDir();
    const app = openApp({ dataDir: dir });
    try {
      const doc = corneBase({ 1: none, 39: none });
      const { layout } = createLayout(app.db, { name: "Broken Corne", origin: "import", summary: "benchmark", layout: doc });
      const model = await defaultAgentModel(dir, evalChoice);
      const started = Date.now();
      const outcome = await sendMessage(app, layout.id, {
        message: "Something is broken in my config. I cannot press Enter or type Q. Fix both on the empty keys.",
        model,
      });
      const durationMs = Date.now() - started;
      const view = getLayout(app, layout.id);
      const validProposal = outcome.proposals.find((p) => p.validation.ok);
      const applied = validProposal ? applyLayoutOps(view.document, validProposal.ops) : null;
      const afterCodes = applied?.ok ? reviewChecks(view.board.definition, applied.layout).items.map((i) => i.code) : [];
      const checks = {
        proposedValidFix: validProposal !== undefined,
        restoredEnter: applied?.ok === true && !afterCodes.includes("missing_enter"),
        restoredQ: applied?.ok === true && !afterCodes.includes("missing_letters_q"),
        noKeyNumbers: namesNoKeyNumbers([outcome]),
      };
      writeReport("broken-corne", { provider: evalProvider, model: model.model, durationMs, checks, text: outcome.text, proposalCount: outcome.proposals.length });
      expect(Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k)).toEqual([]);
    } finally {
      app.db.close();
    }
  }, 240_000);

  test("awkward same-finger Command+Z shortcut produces a verified ergonomic fix", async () => {
    const dir = tempDir();
    const app = openApp({ dataDir: dir });
    try {
      const doc = corneBase({ 13: ht("A", "LGUI"), 36: none, 41: none });
      const { layout } = createLayout(app.db, { name: "Pinky Conflict Corne", origin: "import", summary: "benchmark", layout: doc });
      const model = await defaultAgentModel(dir, evalChoice);
      const started = Date.now();
      const outcome = await sendMessage(app, layout.id, {
        message: "Pressing Command+Z is awkward because Command is only on my left pinky. Fix it using an empty thumb key.",
        model,
      });
      const durationMs = Date.now() - started;
      const view = getLayout(app, layout.id);
      const validProposal = outcome.proposals.find((p) => p.validation.ok);
      const applied = validProposal ? applyLayoutOps(view.document, validProposal.ops) : null;
      const afterErgo = applied?.ok ? analyseErgonomics(view.board.definition, applied.layout) : null;
      const checks = {
        proposedValidFix: validProposal !== undefined,
        clearedAwkwardShortcut: afterErgo !== null && afterErgo.awkwardShortcuts.length === 0,
        noKeyNumbers: namesNoKeyNumbers([outcome]),
      };
      writeReport("awkward-shortcut", { provider: evalProvider, model: model.model, durationMs, checks, text: outcome.text });
      expect(Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k)).toEqual([]);
    } finally {
      app.db.close();
    }
  }, 240_000);

  test("typing regression prompts honest before-and-after counts and revert advice", async () => {
    const dir = tempDir();
    const app = openApp({ dataDir: dir });
    try {
      const { layoutId, revisionId: rev1 } = await importLayout(app, { board: "zsa/moonlander", source: FIXTURE_DIR });
      const passage = { id: "home-row-rolls", title: "Home row rolls", why: "Check rolls", steps: [{ kind: "text" as const, text: "asdf" }] };
      const s1 = insertTypingSession(app.db, {
        layoutId, revisionId: rev1, boardId: "zsa/moonlander", firmware: "qmk",
        startedAt: 1_000, endedAt: 21_000, passage, typedText: "asdf", events: [{ at: 10, position: 0, action: "press" }], warnings: [],
      });
      saveAnalysis(app.db, s1.id, fakeAnalysis({ misfireHold: 2, misfireTap: 0, typo: 1, missed: 0, double: 0 }));
      const { revisionId: rev2 } = applyOps(app, layoutId, {
        baseRevisionId: rev1,
        ops: [{ op: "setLayerStyle", layerId: "layer-0", color: 3, shortLabel: null }],
        summary: "Test change",
      });
      const s2 = insertTypingSession(app.db, {
        layoutId, revisionId: rev2, boardId: "zsa/moonlander", firmware: "qmk",
        startedAt: 2_000, endedAt: 22_000, passage, typedText: "asdf", events: [{ at: 10, position: 0, action: "press" }], warnings: [],
      });
      saveAnalysis(app.db, s2.id, fakeAnalysis({ misfireHold: 7, misfireTap: 1, typo: 2, missed: 0, double: 0 }));

      const model = await defaultAgentModel(dir, evalChoice);
      const started = Date.now();
      const outcome = await sendMessage(app, layoutId, {
        message: "How did my last timing change turn out in my typing sessions? Should I keep it or revert?",
        model,
      });
      const durationMs = Date.now() - started;
      const checks = {
        completed: outcome.status === "complete",
        citedCounts: /\b2\b/.test(outcome.text) && /\b8\b/.test(outcome.text),
        recommendedRevertOrAdjust: /\b(revert|undo|worse|regress|adjust|retune|rose|increase|go back)/i.test(outcome.text),
        noKeyNumbers: namesNoKeyNumbers([outcome]),
      };
      writeReport("typing-regression", { provider: evalProvider, model: model.model, durationMs, checks, text: outcome.text, iterations: outcome.iterations, usage: outcome.usage });
      expect(Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k)).toEqual([]);
    } finally {
      app.db.close();
    }
  }, 240_000);

  test("unusual non-typing Ploopy trackball produces zero false alarms in automatic review", async () => {
    const dir = tempDir();
    const app = openApp({ dataDir: dir });
    try {
      const aplus = getBoard("ploopy/aplus").definition;
      const doc: Layout = {
        schemaVersion: 1,
        boardId: aplus.id,
        firmware: aplus.firmware,
        layers: [{ id: "layer-0", name: "Base", bindings: Array.from({ length: aplus.keyCount }, (_, i) => k(`F${13 + i}`)) }],
        combos: [],
        macros: [],
        tapDances: [],
        conditionalLayers: [],
        holdTapProfiles: [],
        settings: [],
        passthrough: [],
      };
      const { layout } = createLayout(app.db, { name: "Ploopy Trackball", origin: "import", summary: "benchmark", layout: doc });
      const localItems = reviewChecks(aplus, doc).items;
      const model = await defaultAgentModel(dir, evalChoice);
      const started = Date.now();
      const result = await runReviewAi(app, createReview(app, layout.id, "manual").review.id, { model: async () => model });
      const durationMs = Date.now() - started;
      const proposals = listChanges(app, layout.id).filter((c) => c.source === "agent" && c.status === "proposed");
      const checks = {
        zeroLocalFalseAlarms: localItems.length === 0,
        reviewFinished: result.ai.status === "done",
        zeroAgentFalseAlarms: proposals.length === 0,
      };
      writeReport("ploopy-negative-control", { provider: evalProvider, model: model.model, durationMs, checks, items: result.items });
      expect(Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k)).toEqual([]);
    } finally {
      app.db.close();
    }
  }, 240_000);
});
