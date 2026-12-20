import { expect, test } from "bun:test";
import { applyOps, closeApp, importLayout, openApp } from "../../src/app/index.ts";
import { createReview, dismissReviewItem, restoreReviewItem, showReview } from "../../src/app/review.ts";
import { reviewFindings } from "../../src/app/review-read.ts";
import { tempDir } from "../helpers/tmp.ts";
import { STYLE_FIXTURE } from "../helpers/zmk.ts";

test("an older Glove80 check gets the route on its own revision, with its identity, hiding and nearby suggestions intact", async () => {
  const app = openApp({ dataDir: tempDir() });
  try {
    const { layoutId } = await importLayout(app, { board: "moergo/glove80", source: STYLE_FIXTURE });
    const { review } = createReview(app, layoutId, "manual");
    const id = "check:layer_trap:layer-magic:layer-nav/12";
    const before = review.items.find((item) => item.id === id);
    expect(before?.body).toContain("{key:layer-base:54}");
    expect(before?.body).toContain("{key:layer-base:13}");
    app.db.query("UPDATE review_items SET title = ?, body = ? WHERE review_id = ? AND id = ?").run("Old title", "Old warning", review.id, id);
    expect(showReview(app, layoutId).review?.items).toEqual(review.items);
    const read = () => reviewFindings(app, layoutId).review?.items.find((item) => item.id === id);
    expect(read()?.body).toContain("Start with all keys up and only Layer Magic active over Base.");
    expect(read()?.body).toContain("Press Space hold Nav (left thumb, inner, Base) and hold it for over 200 ms");
    expect(read()?.body).toContain("While holding it, tap 3 (left middle, number row, Base) to return to Base. Then let go.");
    expect(read()?.body).not.toContain("hold Space hold");
    dismissReviewItem(app, layoutId, id, () => 28);
    expect(read()).toBeUndefined();
    expect(showReview(app, layoutId).review?.items.find((item) => item.id === id)?.dismissedAt).toBe(28);
    restoreReviewItem(app, layoutId, id);
    applyOps(app, layoutId, {
      baseRevisionId: review.revisionId,
      ops: [{ op: "setBinding", at: { layerId: "layer-magic", position: 13 }, binding: { kind: "none" } }],
      summary: "Block the return on Magic",
    });
    const changed = showReview(app, layoutId);
    expect(changed.review?.items.find((item) => item.id === id)).toEqual(before);
    const latest = changed.local?.items.find((item) => item.id === id);
    expect(latest?.title).toContain("no direct return key");
    expect(latest?.body).not.toContain("{key:layer-base:13}");
    expect(latest?.body).toContain("Add a key");
  } finally {
    closeApp(app);
  }
});
