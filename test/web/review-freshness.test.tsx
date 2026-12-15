import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReviewMarker, ReviewPanel } from "../../src/web/review/ReviewPanel.tsx";
import type { Review } from "../../src/web/review/useReview.ts";
import { showBoard } from "../../src/app/boards.ts";
import { tinyBoard, tinyLayout } from "../helpers/workload.ts";
import { evaluate } from "../../src/validation/validate.ts";

test("an invalidated review offers one fresh-review action rather than pretending a model call failed", () => {
  const html = renderToStaticMarkup(createElement(ReviewPanel, {
    token: "synthetic", review: {
      review: { id: "rvw", layoutId: "lay", revisionId: "rev", trigger: "connect", checkedAt: 0,
        checks: { status: "done", summary: { layers: 1, keys: 4, combos: 0 } }, ai: { status: "failed", reason: "The keyboard reconnected.", model: null },
        freshness: { current: false, reason: "The keyboard reconnected. A fresh analysis is required." }, items: [], fixed: [] },
      stale: true, loaded: true, busy: false, refreshing: false, problem: null, readFailed: false, problemAction: null, loadProblem: null, stopping: false, stop: async () => {}, activities: [], justFixed: [], clearJustFixed() {}, run: async () => {}, dismiss: async () => {}, restore: async () => {}, reload: () => undefined,
     }, layout: tinyLayout(), board: tinyBoard(), rows: {}, boardName: "Synthetic", configName: "Synthetic config", proposals: [], pinnedId: null,
    onPin() {}, onApply: async () => {}, onShowLayer() {}, onPlanRepair() {}, onClose() {},
  }));
  expect(html).toContain("Review out of date");
  expect(html).toContain("The keyboard reconnected. A fresh analysis is required.");
  expect(html.match(/Run a fresh review/g)).toHaveLength(1);
  expect(html).not.toContain("Try again");
  expect(html).not.toContain("br-nothing");
});

function populatedReview(): Review {
  return {
    review: { id: "rvw", layoutId: "lay", revisionId: "rev", trigger: "connect", checkedAt: 0,
      checks: { status: "done", summary: { layers: 1, keys: 4, combos: 0 } }, ai: { status: "done", reason: null, model: null },
      freshness: { current: true, reason: null }, fixed: [], items: [
        { id: "finding", source: "check", kind: "hint", severity: "info", code: "keys_do_nothing", title: "Previous finding", body: "Old result", keys: [{ layerId: "layer-0", position: 0 }], layers: ["layer-0"], proposalId: null, fixes: [], dismissedAt: null },
        { id: "suggestion", source: "agent", kind: "suggestion", severity: "info", code: "suggestion", title: "Previous suggestion", body: "Old proposal", keys: [], layers: [], proposalId: "proposal", fixes: [], dismissedAt: null },
        { id: "hidden", source: "check", kind: "hint", severity: "info", code: "hidden", title: "Hidden finding", body: "Hidden", keys: [], layers: [], proposalId: null, fixes: [], dismissedAt: 1 },
      ] },
    stale: false, loaded: true, busy: false, refreshing: false, problem: null, readFailed: false, problemAction: null, loadProblem: null, stopping: false, stop: async () => {}, activities: [], justFixed: [], clearJustFixed() {},
    run: async () => {}, dismiss: async () => {}, restore: async () => {}, reload: () => undefined,
  };
}

function panel(review: Review, ops: import("../../src/layout/change.ts").ChangeOp[] = []) {
  return renderToStaticMarkup(createElement(ReviewPanel, {
    token: "synthetic", review, layout: tinyLayout(), board: tinyBoard(), rows: {}, boardName: "Synthetic", configName: "Synthetic config",
    geometry: showBoard("zsa/moonlander").geometry, onEditKey() {},
    proposals: [{ changeSetId: "proposal", proposalGroup: null, title: "Synthetic proposal", explanation: "Legacy stored body must not be rendered", status: "proposed", ops,
      validation: evaluate(tinyBoard(), tinyLayout(), ops).result, tradeoffs: { gains: [], costs: [] }, decisionDraft: null }],
    pinnedId: null, onPin() {}, onApply: async () => {}, onShowLayer() {}, onPlanRepair() {}, onClose() {},
  }));
}

test("a review links only to present keys in the current config while the review is ready", () => {
  const r = populatedReview();
  const finding = r.review!.items[0]!;
  finding.keys = [{ layerId: "base", position: 2 }, { layerId: "removed", position: 0 }, { layerId: "base", position: 71 }];
  expect(panel(r).match(/class="br-edit-key"/g)).toHaveLength(1);
  for (const state of [{ busy: true }, { refreshing: true }, { stale: true }, { readFailed: true }]) {
    expect(panel({ ...r, ...state })).not.toContain('class="br-edit-key"');
  }
});

test("a real finding is visible next to the count until the review expires", () => {
  const r = populatedReview();
  const marker = () => renderToStaticMarkup(createElement(ReviewMarker, { review: r, headline: "An empty key", open: false, onToggle() {} }));
  expect(marker()).toContain(">An empty key<");
  r.stale = true;
  expect(marker()).not.toContain("An empty key");
});

test("each row names who found it in plain words (D-690)", () => {
  const r = populatedReview();
  r.justFixed = [{ id: "gone", source: "agent", kind: "problem", severity: "warning", code: "gone", title: "Fixed finding", body: "Fixed", keys: [], layers: [], proposalId: null, fixes: [], dismissedAt: null, fixedSince: "rev" }];
  const html = panel(r);
  expect(html).toContain('<span class="br-src">Found by a check</span>');
  expect(html).toContain('<span class="br-src">Suggested by the model</span>');
  expect(html).toContain('<span class="br-src">Found by the model</span>');
  expect(html).not.toMatch(/class="br-src">(Check|keyloom)</);
});

test("invalid linked proposal withholds both the body and source-checked evidence claim", () => {
  const html = panel(populatedReview(), [{ op: "removeLayer", layerId: "missing" }]);
  expect(html).toContain("change unavailable or invalid for this version");
  expect(html).toContain("cannot be verified");
  expect(html).not.toContain("source checked");
  expect(html).not.toContain("Legacy stored body must not be rendered");
  expect(html).toMatch(/disabled=""[^>]*>Show it on the board/);
  expect(html).toMatch(/class="bar-apply" disabled=""[^>]*>Apply/);
});

for (const phase of ["pending", "running", "request", "initial"] as const) test(`${phase} review hides previous results and all result actions`, () => {
  const r = populatedReview();
  if (phase === "request") { r.busy = true; r.refreshing = true; }
  else if (phase === "initial") r.loaded = false;
  else r.review!.ai.status = phase;
  const html = panel(r);
  expect(html).toContain("Looking over…");
  expect(html).toContain('role="status"');
  expect(html).not.toContain("looked over");
  expect(html).not.toContain("Previous finding");
  expect(html).not.toContain("Previous suggestion");
  expect(html).not.toContain("No findings");
  // Close stays available; no Show/Hide/Fix/Apply/test controls. A running look also has its Stop (R6-12).
  expect(html.match(/<button\b/g)).toHaveLength(phase === "running" ? 2 : 1);
  if (phase === "running") expect(html).toContain("Stop the review");
  const marker = renderToStaticMarkup(createElement(ReviewMarker, { review: r, open: true, onToggle() {} }));
  expect(marker).toContain("Looking over");
});

test("dismissal busy state retains the findings and activity controls rather than replacing their subtree", () => {
  const r = populatedReview();
  r.busy = true;
  const html = panel(r);
  expect(html).toContain("Previous finding");
  expect(html).toContain("What will you use this board for?");
  expect(html).not.toContain("Looking over");
});

test("a failed replacement read has a reachable read-only retry and no running spinner", () => {
  const r = populatedReview();
  r.refreshing = true;
  r.problem = "keyloom couldn't read this config's review. The server didn't answer.";
  r.readFailed = true;
  r.problemAction = { label: "Try again", run() {} };
  for (const loaded of [false, true]) {
    r.loaded = loaded;
    const html = panel(r);
    expect(html).toContain(">Try again</button>");
    expect(html).not.toContain('class="spin"');
    expect(html).not.toContain("Looking over");
    expect(html).not.toContain("Previous finding");
    expect(html).not.toContain("Run a fresh review");
    const marker = renderToStaticMarkup(createElement(ReviewMarker, { review: r, open: false, onToggle() {} }));
    expect(marker).toContain("Review unavailable");
    expect(marker).toContain("<button");
  }
});

test("stale findings are read-only until replaced, and completed findings become interactive", () => {
  const r = populatedReview();
  expect(panel(r)).toContain("Previous finding");
  expect(panel(r)).toContain(">Apply</button>");
  expect(panel(r)).toContain(">Show it on the board</button>");
  expect(panel(r)).toMatch(/<button[^>]*class="sheet-action"[^>]*>Show the layer<\/button>/);
  r.stale = true;
  const html = panel(r);
  const controls = (html.match(/<button\b[^>]*>[^<]*<\/button>/g) ?? []).filter((button) => /Show the layer|>Hide<|Not this|Show hidden|>Apply<|Show it on the board/.test(button));
  expect(controls).toHaveLength(6);
  for (const button of controls) expect(button).toContain('disabled=""');
});

for (const status of ["done", "failed", "unavailable"] as const) test(`${status} review reveals source checks after loading ends`, () => {
  const r = populatedReview();
  r.review!.ai.status = status;
  const html = panel(r);
  expect(html).toContain("Previous finding");
  expect(html).not.toContain('aria-busy="true"');
});

test("a config with no review has one primary action, with activity tests folded under it (D-670)", () => {
  const r = populatedReview();
  r.review = null;
  const html = panel(r);
  expect(html).toContain("Not looked over yet");
  expect(html).not.toContain("looked over ·");
  expect(html.match(/class="bar-apply"/g)).toHaveLength(1);
  expect(html.indexOf("Look it over now")).toBeLessThan(html.indexOf("Also test typing tasks"));
  expect(html).toMatch(/<details[^>]*><summary>Also test typing tasks<\/summary>/);
});
