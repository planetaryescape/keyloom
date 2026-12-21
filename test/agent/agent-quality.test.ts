import { describe, expect, test } from "bun:test";
import { AgentViewSchema } from "../../src/api/open-view.ts";
import { transcriptPrompt } from "../../src/agent/codex/prompt.ts";
import { assembleSystemPrompt } from "../../src/agent/prompt.ts";
import { reviewRequest } from "../../src/agent/review.ts";
import { createTools } from "../../src/agent/tools/index.ts";
import { reviewFindingsText } from "../../src/agent/tools/get-review.ts";
import { typingFindingsText } from "../../src/agent/tools/get-typing-findings.ts";
import { createAgentPorts } from "../../src/app/agent-ports.ts";
import { applyOps, getLayout, importLayout, labReadout, openApp, showReview } from "../../src/app/index.ts";
import { getBoard } from "../../src/boards/registry.ts";
import { reviewText } from "../../src/cli/commands/review.ts";
import type { Analysis } from "../../src/lab/analyse.ts";
import type { Binding, Layout } from "../../src/layout/schema.ts";
import { insertTypingSession, saveAnalysis } from "../../src/persistence/typing-sessions.ts";
import { reviewChecks } from "../../src/validation/review-checks.ts";
import { defaultCommandIndex, matchCommands, type CommandContext } from "../../src/web/chat/commands.ts";
import { grouped, typingEvidenceSummary } from "../../src/web/review/review-words.ts";
import { FIXTURE_DIR } from "../helpers/board.ts";
import { tempDir } from "../helpers/tmp.ts";

const k = (code: string): Binding => ({ kind: "key", code });
const mod = (m: "LSFT" | "RSFT" | "LCTL" | "RCTL" | "LALT" | "LGUI" | "RGUI"): Binding => ({ kind: "modifier", mods: [m] });
const none: Binding = { kind: "none" };

function typingCorneLayout(overrides: Partial<Record<number, Binding>> = {}): Layout {
  const baseBindings: Binding[] = [
    k("TAB"), k("Q"), k("W"), k("E"), k("R"), k("T"),
    k("Y"), k("U"), k("I"), k("O"), k("P"), k("BACKSPACE"),
    k("ESCAPE"), k("A"), k("S"), k("D"), k("F"), k("G"),
    k("H"), k("J"), k("K"), k("L"), k("SEMICOLON"), k("QUOTE"),
    mod("LSFT"), k("Z"), k("X"), k("C"), k("V"), k("B"),
    k("N"), k("M"), k("COMMA"), k("DOT"), k("SLASH"), mod("RSFT"),
    mod("LGUI"), mod("LCTL"), k("SPACE"),
    k("ENTER"), mod("RCTL"), mod("RGUI"),
  ];
  for (const [pos, binding] of Object.entries(overrides)) {
    if (binding !== undefined) baseBindings[Number(pos)] = binding;
  }
  return {
    schemaVersion: 1,
    boardId: "foostan/corne",
    firmware: "zmk",
    layers: [{ id: "layer-0", name: "Base", bindings: baseBindings }],
    combos: [],
    macros: [],
    tapDances: [],
    conditionalLayers: [],
    holdTapProfiles: [],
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

describe("standing missing-key checks and priority ranking", () => {
  const corne = getBoard("foostan/corne").definition;

  test("a complete typing layout raises no missing-key findings", () => {
    const { items } = reviewChecks(corne, typingCorneLayout());
    expect(items).toEqual([]);
  });

  test("detects missing Enter, Space, Backspace, Shift, Escape and missing alphabet letters", () => {
    const noEnter = reviewChecks(corne, typingCorneLayout({ 39: k("SPACE") })).items;
    expect(noEnter.find((i) => i.code === "missing_enter")).toMatchObject({ kind: "problem", severity: "warning", title: "No Enter key is reachable" });

    const noSpace = reviewChecks(corne, typingCorneLayout({ 38: k("ENTER") })).items;
    expect(noSpace.find((i) => i.code === "missing_space")).toMatchObject({ kind: "problem", severity: "warning" });

    const noBspc = reviewChecks(corne, typingCorneLayout({ 11: k("ENTER") })).items;
    expect(noBspc.find((i) => i.code === "missing_backspace")).toMatchObject({ kind: "problem", severity: "warning" });

    const noEsc = reviewChecks(corne, typingCorneLayout({ 12: k("ENTER") })).items;
    expect(noEsc.find((i) => i.code === "missing_escape")).toMatchObject({ kind: "problem", severity: "warning" });

    const noShift = reviewChecks(corne, typingCorneLayout({ 24: k("ENTER"), 35: k("TAB") })).items;
    expect(noShift.find((i) => i.code === "missing_shift")).toMatchObject({ kind: "problem", severity: "warning" });

    const nativeShift = reviewChecks(corne, typingCorneLayout({
      24: { kind: "native", firmware: "zmk", source: "&sk LSHFT", label: "Sticky Shift" },
      35: k("TAB"),
    })).items;
    expect(nativeShift.find((i) => i.code === "missing_shift")).toBeUndefined();

    const customZmkEnter = typingCorneLayout({
      39: { kind: "native", firmware: "zmk", source: "&layer_on_hold 2 ENTER", label: "Enter/OSL2" },
    });
    customZmkEnter.passthrough.push({
      firmware: "zmk",
      file: "keymap.dtsi",
      anchor: "behavior:layer_on_hold",
      source: `layer_on_hold: layer_on_hold {\n  compatible = "zmk,behavior-hold-tap";\n  #binding-cells = <2>;\n  bindings = <&sl>, <&kp>;\n};`,
      refersToLayerIndices: false,
    });
    expect(reviewChecks(corne, customZmkEnter).items.find((i) => i.code === "missing_enter")).toBeUndefined();

    const qmkNativeEnter = reviewChecks(corne, typingCorneLayout({
      39: { kind: "native", firmware: "qmk", source: "LT(2, KC_ENT)", label: "Enter/L2" },
    })).items;
    expect(qmkNativeEnter.find((i) => i.code === "missing_enter")).toBeUndefined();

    const noQ = reviewChecks(corne, typingCorneLayout({ 1: k("W") })).items;
    const qItem = noQ.find((i) => i.code === "missing_letters_q");
    expect(qItem).toMatchObject({ kind: "hint", severity: "info", title: "No Q key is reachable" });

    const noQZ = reviewChecks(corne, typingCorneLayout({ 1: k("W"), 25: k("X") })).items;
    const qzItem = noQZ.find((i) => i.code === "missing_letters_qz");
    expect(qzItem).toMatchObject({ kind: "hint", severity: "info", title: "Missing letters: Q, Z" });
    expect(qzItem?.id).not.toBe(qItem?.id);
  });

  test("does not flag non-typing boards such as trackballs or blank layouts", () => {
    const aplus = getBoard("ploopy/aplus").definition;
    const blankAplus: Layout = {
      schemaVersion: 1,
      boardId: aplus.id,
      firmware: aplus.firmware,
      layers: [{ id: "layer-0", name: "Base", bindings: Array.from({ length: aplus.keyCount }, () => none) }],
      combos: [],
      macros: [],
      tapDances: [],
      conditionalLayers: [],
      holdTapProfiles: [],
      settings: [],
      passthrough: [],
    };
    const items = reviewChecks(aplus, blankAplus).items;
    expect(items.some((i) => i.code.startsWith("missing_"))).toBe(false);
  });

  test("does not duplicate remapper_lockout for missing Escape on kanata", () => {
    const macbook = getBoard("apple/macbook-ansi").definition;
    const bindings = Array.from({ length: macbook.keyCount }, (_, i) => (i < 26 ? k(String.fromCharCode(65 + i)) : none));
    bindings[26] = k("ENTER");
    bindings[27] = k("SPACE");
    bindings[28] = k("BACKSPACE");
    bindings[29] = mod("LSFT");
    bindings[30] = mod("LCTL");
    const doc: Layout = {
      schemaVersion: 1,
      boardId: macbook.id,
      firmware: "kanata",
      layers: [{ id: "layer-0", name: "Base", bindings }],
      combos: [],
      macros: [],
      tapDances: [],
      conditionalLayers: [],
      holdTapProfiles: [],
      settings: [],
      passthrough: [],
    };
    const codes = reviewChecks(macbook, doc).items.map((i) => i.code);
    expect(codes).toContain("remapper_lockout");
    expect(codes).not.toContain("missing_escape");
  });

  test("ranks high-impact problems above hints and empty keys", () => {
    const doc = typingCorneLayout({ 1: k("W"), 39: none, 0: none });
    doc.layers.push({ id: "layer-1", name: "Orphan", bindings: Array.from({ length: corne.keyCount }, () => none) });
    const { items } = reviewChecks(corne, doc);
    const codes = items.map((i) => i.code);
    expect(codes.indexOf("layer_unreachable")).toBeLessThan(codes.indexOf("missing_enter"));
    expect(codes.indexOf("missing_enter")).toBeLessThan(codes.indexOf("missing_letters_q"));
    expect(codes.indexOf("missing_letters_q")).toBeLessThan(codes.indexOf("keys_do_nothing"));

    const g = grouped({ items });
    expect(g.problems.map((i) => i.code)).toEqual(["layer_unreachable", "missing_enter"]);
    expect(g.hints.map((i) => i.code)).toEqual(["missing_letters_q", "keys_do_nothing"]);
  });
});

describe("user-neutral prompts, tool schemas, and personalised context", () => {
  test("assembled prompts, review prompts, and all tool descriptions contain no hardcoded BK", async () => {
    const app = openApp({ dataDir: tempDir() });
    const { layoutId } = await importLayout(app, { board: "zsa/moonlander", source: FIXTURE_DIR });
    const view = getLayout(app, layoutId);
    const ports = createAgentPorts(app, layoutId, null);
    const prompt = assembleSystemPrompt(
      view.board,
      view.document,
      [{ id: "p1", priorityKind: "pinned", statement: "keep Backspace", reason: "stated by BK", subject: { functions: ["key:BACKSPACE"] } }],
      [{ id: "c1", status: "tried_helpful", goal: "Easy Vim Esc", choice: "Esc on thumb", reason: "Pinky hurt", scope: { apps: ["Neovim"], habits: ["Vim normal mode"] }, subject: {}, outcomeNote: "Feels great" }],
      [],
      {
        typing: { sessions: 2, analysed: 2, comparison: { previousSessionId: "ts_1", previousRecordedAt: 1, revisionChanged: true, misfiresBefore: 8, misfiresAfter: 2, errorsBefore: 10, errorsAfter: 3, verdict: "improved" }, latest: { sessionId: "ts_2", recordedAt: 2, seconds: 20, presses: 70, counts: { misfireHold: 2, misfireTap: 0, typo: 1, missed: 0, double: 0 }, findings: [], fingers: [], suggestions: [], notes: [] } },
        dueOutcomes: [{ decisionId: "dec_due", goal: "Raise tapping term", choice: "220 ms", flashedAt: 1 }],
      },
    );
    expect(prompt).not.toMatch(/\bBK\b/);
    expect(prompt).toContain("# Known workflow and habits");
    expect(prompt).toContain("Neovim");
    expect(prompt).toContain("Vim normal mode");
    expect(prompt).toContain("# Recorded typing evidence");
    expect(prompt).toContain("misfires 8 -> 2");
    expect(prompt).toContain("# Changes ready for follow-up");
    expect(prompt).toContain("dec_due");

    const req = reviewRequest("My Board", "rev_1", reviewChecks(view.board.definition, view.document).items);
    expect(req).not.toMatch(/\bBK\b/);

    const tools = createTools(ports, { validation() {} } as never, { onProposal() {}, onPriority() {} });
    for (const tool of tools) {
      expect(tool.description).not.toMatch(/\bBK\b/);
    }
    expect(typingFindingsText({ sessions: 0, analysed: 0 })).not.toMatch(/\bBK\b/);
    expect(reviewFindingsText({ layoutId, headRevisionId: view.revision.id, review: null })).not.toMatch(/\bBK\b/);
    expect(transcriptPrompt([{ role: "user", content: [{ type: "text", text: "hi" }] }, { role: "assistant", content: [{ type: "text", text: "hello" }] }, { role: "user", content: [{ type: "text", text: "check" }] }])).not.toMatch(/\bBK\b/);
    app.db.close();
  });
});

describe("natural-language review and typing-lab commands plus open_view review", () => {
  const ctx: CommandContext = {
    boardName: "Corne",
    currentId: "lay_1",
    configs: [{ id: "lay_1", name: "Main", onKeyboard: true }],
  };
  const enter = (text: string) => {
    const rows = matchCommands(text, ctx);
    const index = defaultCommandIndex(text, rows);
    return index === rows.length ? "ask" : rows[index]?.kind;
  };

  test("all 12 natural review requests open Board review directly", () => {
    for (const phrase of [
      "Review my layout",
      "What should I fix?",
      "Are there any issues with my config?",
      "What's wrong with my config?",
      "What is wrong with my layout?",
      "Check this keyboard",
      "What could I improve about this layout?",
      "Find problems in my layout",
      "Can you review my config?",
      "Show me what needs fixing",
      "Audit my keymap",
      "Anything wrong with this keyboard?",
    ]) {
      expect(enter(phrase), phrase).toBe("review");
    }
  });

  test("natural typing-observation requests open the lab while negative controls stay in chat", () => {
    for (const phrase of [
      "Watch me type and suggest improvements",
      "Watch my typing",
      "Can you watch how I type and give me feedback?",
      "Observe my typing and tell me what to fix",
      "Watch me type and suggest changes",
      "Can you check how I type?",
      "Test my home row mods",
    ]) {
      expect(enter(phrase), phrase).toBe("lab");
    }
    for (const control of [
      "Don't watch my typing",
      "How do I disable the typing lab?",
      "Don't sync this",
      "Can I change how my home row mods work?",
      "What does the typing lab record?",
    ]) {
      expect(enter(control), control).toBe("ask");
    }
  });

  test("open_view schema and tool support review", async () => {
    expect(AgentViewSchema.parse("review")).toBe("review");
    const app = openApp({ dataDir: tempDir() });
    const { layoutId } = await importLayout(app, { board: "zsa/moonlander", source: FIXTURE_DIR });
    const opened: string[] = [];
    const ports = createAgentPorts(app, layoutId, null);
    ports.openView = async (view) => {
      opened.push(view);
      return { version: 1, status: "opened" };
    };
    const tools = createTools(ports, { validation() {} } as never, { onProposal() {}, onPriority() {} });
    const openView = tools.find((t) => t.name === "open_view");
    const raw = String(await openView?.run({ view: "review" }));
    expect(JSON.parse(raw)).toEqual({ version: 1, status: "opened" });
    expect(opened).toEqual(["review"]);
    app.db.close();
  });
});

describe("before-and-after typing session comparison across lab, review, and agent", () => {
  test("quantifies improvement and regression across sessions and surfaces it in review and tools", async () => {
    const app = openApp({ dataDir: tempDir() });
    const { layoutId, revisionId: rev1 } = await importLayout(app, { board: "zsa/moonlander", source: FIXTURE_DIR });
    const passage = { id: "home-row-rolls", title: "Home row rolls", why: "Check rolls", steps: [{ kind: "text" as const, text: "asdf" }] };

    const s1 = insertTypingSession(app.db, {
      layoutId, revisionId: rev1, boardId: "zsa/moonlander", firmware: "qmk",
      startedAt: 1_000, endedAt: 21_000, passage, typedText: "asdf", events: [{ at: 10, position: 0, action: "press" }], warnings: [],
    });
    saveAnalysis(app.db, s1.id, fakeAnalysis({ misfireHold: 7, misfireTap: 2, typo: 1, missed: 0, double: 0 }));

    // Apply a layout revision and record an improved session.
    const { revisionId: rev2 } = applyOps(app, layoutId, {
      baseRevisionId: rev1,
      ops: [{ op: "setLayerStyle", layerId: "layer-0", color: 2, shortLabel: null }],
      summary: "Style base layer",
    });
    const s2 = insertTypingSession(app.db, {
      layoutId, revisionId: rev2, boardId: "zsa/moonlander", firmware: "qmk",
      startedAt: 2_000, endedAt: 22_000, passage, typedText: "asdf", events: [{ at: 10, position: 0, action: "press" }], warnings: [],
    });
    saveAnalysis(app.db, s2.id, fakeAnalysis({ misfireHold: 1, misfireTap: 1, typo: 1, missed: 0, double: 0 }));

    const improvedReadout = labReadout(app, s2.id).readout;
    expect(improvedReadout?.comparison).toMatchObject({
      previousSessionId: s1.id,
      revisionChanged: true,
      misfiresBefore: 9,
      misfiresAfter: 2,
      errorsBefore: 10,
      errorsAfter: 3,
      verdict: "improved",
    });

    const reviewView = showReview(app, layoutId);
    expect(reviewView.typingEvidence?.comparison?.verdict).toBe("improved");
    expect(typingEvidenceSummary(reviewView.typingEvidence!)).toContain("Misfires fell from 9 to 2 after your last change.");
    expect(reviewText(app, reviewView, "Moonlander")).toContain("misfires 9 -> 2 (improved)");

    // Now record a regressed session and verify the revert guidance surfaces.
    const s3 = insertTypingSession(app.db, {
      layoutId, revisionId: rev2, boardId: "zsa/moonlander", firmware: "qmk",
      startedAt: 3_000, endedAt: 23_000, passage, typedText: "asdf", events: [{ at: 10, position: 0, action: "press" }], warnings: [],
    });
    saveAnalysis(app.db, s3.id, fakeAnalysis({ misfireHold: 6, misfireTap: 1, typo: 2, missed: 0, double: 0 }));

    const findings = createAgentPorts(app, layoutId, null).typingFindings();
    expect(findings.comparison).toMatchObject({ previousSessionId: s2.id, misfiresBefore: 2, misfiresAfter: 7, verdict: "regressed" });
    const text = typingFindingsText(findings);
    expect(text).toContain("misfires 2 -> 7 (+5)");
    expect(text).toContain("Outcome: regressed");
    expect(text).toContain("Consider reverting or adjusting the recent change.");
    app.db.close();
  });
});
