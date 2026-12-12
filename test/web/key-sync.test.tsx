import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { reconcileSavedSlots } from "../../src/web/editor/saved-slots.ts";
import type { BoardSync } from "../../src/api/http.ts";
import { AfterApplyContext, AfterApplyNote } from "../../src/web/release/AfterApply.tsx";

function saved(state: BoardSync["state"], headRevisionId = "new", layoutId = "daily", last: BoardSync["last"] = null) {
  const board = { firmware: "qmk", name: "Moonlander" };
  const sync: BoardSync = {
    boardId: "zsa/moonlander", boardName: board.name, layoutId, layoutName: "Work", headRevisionId,
    otherLayouts: 1, state, last,
    auto: { on: false, choice: false, paused: false, proven: false, provenAt: null, dueAt: null },
  };
  const noop = () => {};
  return renderToStaticMarkup(
    <AfterApplyContext.Provider value={{
      board, sync, layoutId: "daily", revisionId: "new", onApplyNow: noop, onOpenStatus: noop, onReplaceForeign: noop, onPutOn: noop,
    }}>
      <AfterApplyNote board={board} onOpenRelease={noop} compact />
    </AfterApplyContext.Provider>,
  );
}

test("a saved key only confirms the revision and layout on screen", () => {
  const done = saved({ kind: "in_sync" });
  expect(done).toContain("It is on your Moonlander.");
  expect(done).not.toContain("Build and flash");
  for (const stale of [saved({ kind: "in_sync" }, "old"), saved({ kind: "in_sync" }, "new", "work")]) {
    expect(stale).not.toContain("It is on your Moonlander.");
    expect(stale).toContain("Build and flash");
  }
});

test("the key card offers a failed build again and leaves a running sync alone", () => {
  const running = saved({ kind: "syncing", step: "writing", trigger: "manual", startedAt: 1, syncId: "sync" });
  expect(running).toContain("putting it on your Moonlander now");
  expect(running).not.toContain("<button");
  const failed = saved({ kind: "behind", changes: 1, why: "failed", error: "build failed" });
  expect(failed).toContain("Saved");
  expect(failed).toContain("Build and flash");
  expect(failed).not.toContain("It is on your Moonlander.");
});

test("editing while an older version writes does not attribute that write to the new key", () => {
  const state = { kind: "syncing", step: "writing", trigger: "manual", startedAt: 1, syncId: "sync" } as const;
  const last = {
    id: "sync", trigger: "manual", status: "flashing", step: "writing", revisionId: "old", startedAt: 1,
    finishedAt: null, failure: null, error: null, timings: { waitMs: null, buildMs: null, flashMs: null, totalMs: null },
  } as const;
  expect(saved(state, "new", "daily", last)).toContain("An earlier version is still syncing.");
  expect(saved(state, "new", "daily", { ...last, revisionId: "new" })).toContain("putting it on your Moonlander now");
});

test("a failed read keeps the write pending until its own revision appears", () => {
  const first = { layerId: "base", position: 1 };
  const second = { layerId: "base", position: 2 };
  const saved = { visible: [first], awaiting: { from: "old", revisionId: "new", slots: [first, second] } };
  expect(reconcileSavedSlots(saved, "old", true)).toBe(saved);
  const recovered = reconcileSavedSlots(saved, "new", false);
  expect(recovered).toEqual({ visible: [first, second] });
  expect(reconcileSavedSlots(recovered, "new", true)).toEqual({ visible: [] });
  expect(reconcileSavedSlots(saved, "new", true)).toEqual({ visible: [] });
  expect(reconcileSavedSlots(saved, "another", false)).toEqual({ visible: [first] });
});
