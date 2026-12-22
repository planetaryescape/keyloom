import { describe, expect, test } from "bun:test";
import { getLayout, importLayout, openApp, showReview } from "../../src/app/index.ts";
import { getBoard } from "../../src/boards/registry.ts";
import type { Binding, Layout } from "../../src/layout/schema.ts";
import { insertTypingSession } from "../../src/persistence/typing-sessions.ts";
import { analyseErgonomics, buildLayerHeatmaps } from "../../src/validation/ergonomics.ts";
import { reviewChecks } from "../../src/validation/review-checks.ts";
import { defaultCommandIndex, matchCommands, type CommandContext } from "../../src/web/chat/commands.ts";
import { FIXTURE_DIR } from "../helpers/board.ts";
import { tempDir } from "../helpers/tmp.ts";

const k = (code: string): Binding => ({ kind: "key", code });
const mod = (m: "LSFT" | "RSFT" | "LCTL" | "RCTL" | "LALT" | "LGUI" | "RGUI"): Binding => ({ kind: "modifier", mods: [m] });
const ht = (code: string, m: "LSFT" | "RSFT" | "LCTL" | "RCTL" | "LALT" | "LGUI" | "RGUI"): Binding => ({
  kind: "holdTap", tap: { code }, hold: { mods: [m] }, profileId: "hrm",
});
const none: Binding = { kind: "none" };

function qwertyCorne(overrides: Partial<Record<number, Binding>> = {}): Layout {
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
    layers: [
      { id: "layer-0", name: "Base", bindings },
      { id: "layer-1", name: "Nav", bindings: bindings.map((_, i) => (i === 18 ? k("LEFT") : i === 19 ? k("DOWN") : i === 20 ? k("UP") : i === 21 ? k("RIGHT") : { kind: "transparent" })) },
    ],
    combos: [],
    macros: [],
    tapDances: [],
    conditionalLayers: [],
    holdTapProfiles: [{ id: "hrm", name: "HRM", firmware: "zmk", options: { flavor: "balanced", "tapping-term-ms": 200 } }],
    settings: [],
    passthrough: [],
  };
}

describe("static ergonomics analysis and per-layer usage heatmaps", () => {
  const corne = getBoard("foostan/corne").definition;

  test("healthy QWERTY Corne reports balanced static ergonomics and zero ergonomic alarms", () => {
    const doc = qwertyCorne();
    const ergo = analyseErgonomics(corne, doc);
    expect(ergo).not.toBeNull();
    expect(ergo!.leftHandPct + ergo!.rightHandPct).toBeCloseTo(100, 1);
    expect(ergo!.pinkyPct).toBeLessThan(22);
    expect(ergo!.awkwardShortcuts).toEqual([]);
    expect(ergo!.layers).toHaveLength(2);
    expect(ergo!.layers[0]?.source).toBe("estimated");
    expect(Object.keys(ergo!.layers[0]?.keys ?? {}).length).toBeGreaterThan(30);
    expect(Object.keys(ergo!.layers[1]?.keys ?? {}).length).toBe(4);

    const codes = reviewChecks(corne, doc).items.map((i) => i.code);
    expect(codes).not.toContain("awkward_shortcut");
    expect(codes).not.toContain("pinky_overload");
    expect(codes).not.toContain("same_finger_hotspots");
  });

  test("detects same-finger shortcut conflicts when solo Command shares left pinky with Z", () => {
    const doc = qwertyCorne({
      13: ht("A", "LGUI"),
      36: k("TAB"),
      41: k("TAB"),
    });
    const ergo = analyseErgonomics(corne, doc);
    expect(ergo?.awkwardShortcuts.some((s) => s.shortcut.includes("Command+Z"))).toBe(true);
    const hint = reviewChecks(corne, doc).items.find((i) => i.code === "awkward_shortcut");
    expect(hint).toMatchObject({ kind: "hint", severity: "info" });
    expect(hint?.body).toContain("Command+Z");
  });

  test("detects high same-finger bigram hotspots when top English pairs share one finger", () => {
    const doc = qwertyCorne({
      4: k("T"),
      16: k("H"),
      28: k("E"),
      3: k("I"),
      15: k("N"),
      27: k("R"),
      5: k("D"),
      17: k("C"),
      18: k("F"),
      29: k("G"),
      8: k("V"),
      30: k("B"),
    });
    const ergo = analyseErgonomics(corne, doc);
    expect(ergo!.sameFingerBigramPct).toBeGreaterThanOrEqual(9);
    expect(ergo!.topSameFingerPairs.some((p) => p.pair === "TH" || p.pair === "HE")).toBe(true);
    const hint = reviewChecks(corne, doc).items.find((i) => i.code === "same_finger_hotspots");
    expect(hint).toMatchObject({ kind: "hint", severity: "info" });
  });

  test("returns null ergonomics for non-typing trackballs", () => {
    const aplus = getBoard("ploopy/aplus").definition;
    const blank: Layout = {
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
    expect(analyseErgonomics(aplus, blank)).toBeNull();
  });

  test("switches base-layer heatmap to observed press counts once recorded typing sessions exist", async () => {
    const app = openApp({ dataDir: tempDir() });
    const { layoutId, revisionId } = await importLayout(app, { board: "zsa/moonlander", source: FIXTURE_DIR });
    const before = showReview(app, layoutId);
    expect(before.ergonomics?.layers[0]?.source).toBe("estimated");

    const events = Array.from({ length: 24 }, (_, i) => ({ at: i * 50, position: i % 3 === 0 ? 15 : 28, action: "press" as const }));
    insertTypingSession(app.db, {
      layoutId, revisionId, boardId: "zsa/moonlander", firmware: "qmk",
      startedAt: 1_000, endedAt: 5_000,
      passage: { id: "starter", title: "Starter", why: "Check", steps: [{ kind: "text", text: "test" }] },
      typedText: "test", events, warnings: [],
    });

    const after = showReview(app, layoutId);
    expect(after.ergonomics?.layers[0]).toMatchObject({ source: "observed", observedPresses: 24 });
    expect(after.ergonomics?.layers[0]?.keys["28"]).toBe(1);
    expect(after.ergonomics?.layers[0]?.keys["15"]).toBe(0.5);
    expect(buildLayerHeatmaps(getLayout(app, layoutId).board.definition, getLayout(app, layoutId).document).length).toBeGreaterThan(1);
    app.db.close();
  });

  test("heatmap command opens usage heatmap locally", () => {
    const ctx: CommandContext = { boardName: "Corne", currentId: "lay_1", configs: [{ id: "lay_1", name: "Main", onKeyboard: true }] };
    for (const phrase of ["heatmap", "show usage heatmap", "open key usage"]) {
      const rows = matchCommands(phrase, ctx);
      expect(rows[0]?.kind).toBe("heatmap");
      expect(defaultCommandIndex(phrase, rows)).toBe(0);
    }
  });
});
