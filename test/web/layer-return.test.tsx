import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { importZmkSource } from "../../src/firmware/zmk/import.ts";
import { reviewChecks } from "../../src/validation/review-checks.ts";
import type { ReviewItem } from "../../src/validation/review-item.ts";
import { defaultCommandIndex } from "../../src/web/chat/commands.ts";
import { layerAnswer } from "../../src/web/review/layer-question.ts";
import { ReviewPanel } from "../../src/web/review/ReviewPanel.tsx";
import type { Review } from "../../src/web/review/useReview.ts";
import { glove80, STYLE_FIXTURE } from "../helpers/zmk.ts";

const { definition: board, geometry } = await glove80();
const { layout } = await importZmkSource(STYLE_FIXTURE, board);
const { summary, items } = reviewChecks(board, layout);
const trap = items.find((item) => item.code === "layer_trap")!;

function guide(item: ReviewItem, flags: Partial<Review> = {}) {
  const review: Review = {
    review: {
      id: "review", layoutId: "layout", revisionId: "revision", trigger: "manual", checkedAt: 0,
      checks: { status: "done", summary }, ai: { status: "done", reason: null, model: null },
      freshness: { current: true, reason: null }, fixed: [], items: [item],
    },
    stale: false, loaded: true, busy: false, refreshing: false, problem: null, readFailed: false, problemAction: null, loadProblem: null,
    stopping: false, stop: async () => {}, activities: [], justFixed: [], clearJustFixed() {}, run: async () => {},
    dismiss: async () => {}, restore: async () => {}, reload() {}, ...flags,
  };
  return renderToStaticMarkup(
    <ReviewPanel token="synthetic" review={review} layout={layout} board={board} geometry={geometry} rows={board.rows} boardName="Glove80" configName="Writing"
      proposals={[]} pinnedId={null} onPin={() => {}} onApply={async () => {}} onShowLayer={() => {}} onEditKey={() => {}} onPlanRepair={() => {}} onClose={() => {}} />,
  );
}

test("the guide names the two keys to use and keeps editing the entry key separate", () => {
  const html = guide(trap);
  expect(html).toContain("Hold Space for over 200 ms");
  expect(html).toContain("left thumb");
  expect(html).toContain("Tap 3, then release Space");
  expect(html).toContain("left middle, number row");
  expect(html).toContain("Play on the layout");
  expect(html).toContain("Edit the key that opens Layer Magic");
  expect(html).not.toContain("Edit left ring");
  expect(html).not.toContain("Preview fix");
});

test("only a current, visible local check can show a key sequence", () => {
  expect(guide(trap, { stale: true })).not.toContain("200 ms");
  for (const html of [guide({ ...trap, source: "agent" }), guide({ ...trap, dismissedAt: 1 }), guide(trap, { stale: true }), guide(trap, { busy: true })]) {
    expect(html).not.toContain("Play on the layout");
  }
});

test("an explicit question about Magic names the left Space and opens the matching guide first", () => {
  for (const text of [
    "How do I get back from Magic?", "How do I leave Layer Magic?", "How do I get back to Base from Magic?",
    "I’m stuck on Magic", "How do I exit the Magic layer?", "Get me out of Magic", "How do I turn off Layer Magic?",
    "How do I return to Base from the Magic layer?",
  ]) {
    const row = layerAnswer(text, layout, board, geometry, items);
    expect(row).toMatchObject({ kind: "review", guide: { findingId: trap.id, layerId: "layer-magic", hold: 54, tap: 13, waitMs: 200 } });
    if (!row || row.kind !== "review") throw Error("Expected a local review");
    expect(row.detail).toContain("Space (left thumb");
    expect(row.detail).toContain("Tap 3");
    expect(defaultCommandIndex(text, [row])).toBe(0);
  }
});

test("a different goal, an ambiguous name and a hidden check do not become a return guide", () => {
  for (const text of [
    "Exit the app", "How do I escape?", "How do I leave Nav?", "How do I get back to Nav from Magic?",
    "How do I get back from Magic and keep Space?", "Turn off Magic on startup", "Remap Space to Magic",
  ]) expect(layerAnswer(text, layout, board, geometry, items)).toBeNull();
  const text = "How do I exit Magic?";
  const another = { ...layout.layers[2]!, id: "other", name: "Magic" };
  expect(layerAnswer(text, { ...layout, layers: [...layout.layers, another] }, board, geometry, items)).toBeNull();
  expect(layerAnswer(text, layout, board, geometry, [{ ...trap, dismissedAt: 2 }])).toBeNull();
  expect(layerAnswer(text, layout, board, geometry, [{ ...trap, source: "agent" }])).toBeNull();
});
