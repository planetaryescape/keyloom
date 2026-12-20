import { expect, spyOn, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { reviewChecks } from "../../src/validation/review-checks.ts";
import * as repairs from "../../src/validation/roll-repair.ts";
import { ReviewPanel } from "../../src/web/review/ReviewPanel.tsx";
import type { RollControls } from "../../src/web/review/RollPreview.tsx";
import { type Review, useRollRepairs } from "../../src/web/review/useReview.ts";
import { mount, setUpDom } from "../helpers/dom.tsx";
import { key, tinyBoard, tinyLayout } from "../helpers/workload.ts";

await setUpDom();

function sample(firmware: "zmk" | "qmk" = "zmk") {
  const board = { ...tinyBoard(), firmware, rows: { home: [0, 1, 2, 3] } };
  const layout = tinyLayout([
    { kind: "holdTap", profileId: "hm", tap: { code: "F" }, hold: { mods: ["LSFT"] } },
    key("G"), key("H"), { kind: "holdTap", profileId: "hm", tap: { code: "J" }, hold: { mods: ["RSFT"] } },
  ]);
  layout.firmware = firmware;
  layout.holdTapProfiles = [{ id: "hm", name: "Home", firmware, options: firmware === "zmk" ? { "tapping-term-ms": 245, flavor: "balanced" } : {} }];
  const local = { ...reviewChecks(board, layout), revisionId: "rev" };
  return { board, layout, local };
}

function panel(phase: "hint" | "preview" | "refresh" | "refresh-preview", firmware: "zmk" | "qmk" = "zmk") {
  const { board, layout, local } = sample(firmware);
  const fixes = local.items.flatMap((item) => repairs.rollRepair(board, layout, item) ?? []);
  const preview = phase === "preview" || phase === "refresh-preview" ? fixes[0] ?? null : null;
  const rolls: RollControls = {
    fixes, preview, layoutId: "test", revisionId: "rev", busy: false,
    demo: preview?.example ? { action: "roll", first: preview.example.first, second: preview.example.next } : null,
    onShow() {}, onSave: async () => null, onLatest() {},
  };
  const review: Review = {
    review: null, local, stale: false, loaded: true, busy: phase === "refresh", refreshing: phase === "refresh" || phase === "refresh-preview",
    problem: null, readFailed: false, problemAction: null, loadProblem: null, stopping: false, stop: async () => {},
    activities: [], justFixed: [], clearJustFixed() {}, run: async () => {}, dismiss: async () => {}, restore: async () => {}, reload() {},
  };
  return renderToStaticMarkup(createElement(ReviewPanel, {
    token: "synthetic", review, layout, board, rolls, rows: board.rows, boardName: "Synthetic", configName: "Test",
    proposals: [], pinnedId: null, onPin() {}, onApply: async () => {}, onShowLayer() {}, onPlanRepair() {}, onClose() {},
  }));
}

test("a local hint previews without chat and a refresh removes the action", () => {
  const html = panel("hint");
  expect(html).toContain("Preview fix");
  expect(html).toContain("If you press G before you release F");
  expect(html).not.toContain("Save for");
  expect(panel("refresh")).not.toContain("Preview fix");
});

test("the preview describes both letters and the cost of a one-handed shortcut before enabling save", () => {
  const html = panel("preview");
  expect(html).toContain("A quick F followed by G types fg");
  expect(html).toContain("245\u00a0ms");
  expect(html).toContain("Board review");
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Save for 2 keys/);
  expect(html).not.toContain("Run full review");
});

test("an open preview withholds its keys and save button while a new review is arriving", () => {
  const html = panel("refresh-preview");
  expect(html).toContain('aria-busy="true"');
  expect(html).not.toContain("Keep quick rolls as letters");
  expect(html).not.toContain("Save for");
  expect(html).not.toContain("Preview fix");
});

test("QMK spells out the layout-wide change and includes names for its caps", () => {
  const html = panel("preview", "qmk");
  expect(html).toContain("every tap-hold key on every layer");
  expect(html).toContain("Key names and positions");
  expect(html).toContain("Save for 2 keys");
});

test("reopening an unchanged review reuses its repair and never shows a previous board, layout or finding", async () => {
  const { board, layout, local } = sample();
  const compute = spyOn(repairs, "rollRepair");
  function Hint({ show, hardware = board, config = layout, findings = local }: {
    show: boolean; hardware?: typeof board; config?: typeof layout; findings?: typeof local | null;
  }) {
    const fixes = useRollRepairs(hardware, config, findings?.items, show);
    return <output>{fixes[0]?.term}</output>;
  }
  try {
    const { render } = await mount(<Hint show={false} />);
    expect(compute).not.toHaveBeenCalled();
    await render(<Hint show />);
    expect(document.body.textContent).toBe("245");
    const calls = compute.mock.calls.length;
    expect(calls).toBeGreaterThan(0);
    await render(<Hint show={false} />);
    expect(document.body.textContent).toBe("");
    await render(<Hint show />);
    expect(document.body.textContent).toBe("245");
    expect(compute).toHaveBeenCalledTimes(calls);
    const changed = structuredClone(layout);
    changed.holdTapProfiles[0]!.options["tapping-term-ms"] = 210;
    await render(<Hint show config={changed} />);
    expect(document.body.textContent).toBe("210");
    await render(<Hint show config={changed} hardware={{ ...board, rows: { home: [] } }} />);
    expect(document.body.textContent).toBe("");
    await render(<Hint show />);
    expect(document.body.textContent).toBe("245");
    await render(<Hint show findings={{ ...local, items: local.items.map((item) => ({ ...item, dismissedAt: 10 })) }} />);
    expect(document.body.textContent).toBe("");
    await render(<Hint show findings={null} />);
    expect(document.body.textContent).toBe("");
  } finally {
    compute.mockRestore();
  }
});
