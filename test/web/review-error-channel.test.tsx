import { afterEach, describe, expect, test } from "bun:test";
import { act, useLayoutEffect, useState } from "react";
import type { ReviewEvent, ReviewResponse } from "../../src/api/review.ts";
import { ReviewMarker, ReviewPanel } from "../../src/web/review/ReviewPanel.tsx";
import { type Review, useReview } from "../../src/web/review/useReview.ts";
import { mount, setUpDom } from "../helpers/dom.tsx";
import { tinyBoard, tinyLayout } from "../helpers/workload.ts";

await setUpDom();

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

type Pending = { method: string; finish: (result: ReviewResponse) => void; fail: () => void };

const response = (status: "done" | "running" = "done"): ReviewResponse => ({
  layoutId: "lay",
  headRevisionId: "rev",
  review: {
    id: "review-lay",
    layoutId: "lay",
    revisionId: "rev",
    trigger: "connect",
    checkedAt: Date.now(),
    checks: { status: "done", summary: { layers: 1, keys: 4, combos: 0 } },
    ai: { status, model: "synthetic", reason: null },
    freshness: { current: true, reason: null },
    fixed: [],
    items: [{
      id: "finding",
      source: "check",
      code: "test-finding",
      kind: "hint",
      severity: "info",
      title: "Finding for lay",
      body: "Synthetic source finding.",
      keys: [],
      layers: ["base"],
      fixes: [],
      proposalId: null,
      dismissedAt: null,
    }],
  },
});

describe("review read and action error channels", () => {
  test("a POST rejection held across a matching review event and replacement GET never triggers the failed-read state", async () => {
    const pending: Pending[] = [];
    globalThis.fetch = Object.assign(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (!path.includes("/review")) return Response.json({}, { status: 404 });
      return new Promise<Response>((resolve) => pending.push({
        method: init?.method ?? "GET",
        finish: (result) => resolve(Response.json(result)),
        fail: () => resolve(Response.json({ error: "Synthetic failure" }, { status: 500 })),
      }));
    }, { preconnect: originalFetch.preconnect });

    let current!: Review;
    let sendEvent!: (event: ReviewEvent) => void;
    function Harness() {
      const [event, setEvent] = useState<ReviewEvent | null>(null);
      const review = useReview("synthetic", "lay", "rev", event, false);
      useLayoutEffect(() => {
        current = review;
        sendEvent = setEvent;
      });
      return (
        <div>
          <ReviewMarker review={review} open onToggle={() => {}} />
          <ReviewPanel
            token="synthetic"
            review={review}
            layout={tinyLayout()}
            board={tinyBoard()}
            rows={{}}
            boardName="Synthetic"
            configName="Daily"
            proposals={[]}
            pinnedId={null}
            onPin={() => {}}
            onApply={async () => {}}
            onShowLayer={() => {}}
            onPlanRepair={() => {}}
            onClose={() => {}}
          />
        </div>
      );
    }

    await mount(<Harness />);
    expect(pending).toHaveLength(1);
    await act(async () => { pending.shift()!.finish(response("done")); });
    expect(document.body.textContent ?? "").toContain("Finding for lay");

    let dismissPromise!: Promise<void>;
    await act(async () => { dismissPromise = current.dismiss("finding"); });
    const post = pending.shift()!;
    expect(post.method).toBe("POST");

    await act(async () => {
      sendEvent({ type: "review", layoutId: "lay", revisionId: "rev", reviewId: "review-lay", aiStatus: "running" });
    });
    const replacementGet = pending.shift()!;
    expect(replacementGet.method).toBe("GET");

    await act(async () => {
      post.fail();
      await dismissPromise;
    });
    expect(current.readFailed).toBe(false);
    expect(document.querySelector(".br-marker")?.textContent ?? "").not.toContain("Review unavailable");
    expect(document.querySelector(".br-panel [role='alert']")).toBeNull();

    await act(async () => { replacementGet.finish(response("done")); });
    expect(document.body.textContent ?? "").toContain("Finding for lay");
    expect(current.readFailed).toBe(false);
    expect(current.problem).toBeNull();
  });

  test("a failed stop action on a running review keeps readFailed false and still shows the stop failure", async () => {
    const pending: Pending[] = [];
    globalThis.fetch = Object.assign(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (!path.includes("/review")) return Response.json({}, { status: 404 });
      return new Promise<Response>((resolve) => pending.push({
        method: init?.method ?? "GET",
        finish: (result) => resolve(Response.json(result)),
        fail: () => resolve(Response.json({ error: "Synthetic stop failure" }, { status: 500 })),
      }));
    }, { preconnect: originalFetch.preconnect });

    let current!: Review;
    function Harness() {
      const review = useReview("synthetic", "lay", "rev", null, true);
      useLayoutEffect(() => { current = review; });
      return (
        <div>
          <ReviewMarker review={review} open onToggle={() => {}} />
          <ReviewPanel
            token="synthetic"
            review={review}
            layout={tinyLayout()}
            board={tinyBoard()}
            rows={{}}
            boardName="Synthetic"
            configName="Daily"
            proposals={[]}
            pinnedId={null}
            onPin={() => {}}
            onApply={async () => {}}
            onShowLayer={() => {}}
            onPlanRepair={() => {}}
            onClose={() => {}}
          />
        </div>
      );
    }

    await mount(<Harness />);
    await act(async () => { pending.shift()!.finish(response("running")); });
    let stopPromise!: Promise<void>;
    await act(async () => { stopPromise = current.stop(); });
    const stopPost = pending.shift()!;
    expect(stopPost.method).toBe("POST");
    await act(async () => {
      stopPost.fail();
      await stopPromise;
    });
    expect(current.readFailed).toBe(false);
    expect(document.querySelector(".br-marker")?.textContent ?? "").not.toContain("Review unavailable");
    expect(document.querySelector(".br-panel [role='alert']")?.textContent ?? "").toContain("stop");
  });
});
