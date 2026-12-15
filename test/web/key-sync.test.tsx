import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { reconcileSavedSlots } from "../../src/web/editor/saved-slots.ts";
import type { BoardSync } from "../../src/api/http.ts";
import { AfterApplyContext, AfterApplyNote } from "../../src/web/release/AfterApply.tsx";

function saved(state: BoardSync["state"], headRevisionId = "new", layoutId = "daily", last: BoardSync["last"] = null, live = true, proven = false) {
  const board = { firmware: "qmk", name: "Moonlander" };
  const sync: BoardSync = {
    boardId: "zsa/moonlander", boardName: board.name, layoutId, layoutName: "Work", headRevisionId,
    otherLayouts: 1, state, last,
    auto: { on: false, choice: false, paused: false, proven, provenAt: null, dueAt: null },
  };
  const noop = () => {};
  return renderToStaticMarkup(
    <AfterApplyContext.Provider value={{
      board, sync, layoutId: "daily", revisionId: "new", live, onApplyNow: noop, onOpenStatus: noop, onReplaceForeign: noop, onPutOn: noop,
    }}>
      <AfterApplyNote board={board} onOpenRelease={noop} compact />
    </AfterApplyContext.Provider>,
  );
}

test("a saved key only confirms the revision and layout on screen", () => {
  const done = saved({ kind: "in_sync" });
  expect(done).toContain("It is on your Moonlander.");
  expect(done).not.toContain("Build and flash");
  const stale = saved({ kind: "in_sync" }, "old");
  expect(stale).not.toContain("It is on your Moonlander.");
  expect(stale).toContain("Checking the latest change.");
  expect(stale).not.toContain("Build and flash");
  const other = saved({ kind: "in_sync" }, "new", "work");
  expect(other).not.toContain("It is on your Moonlander.");
  expect(other).toContain("Build and flash");
  expect(saved({ kind: "not_connected" }, "new", "work")).toContain("“Work” is selected for your Moonlander.");
  expect(saved({ kind: "not_connected" }, "new", "work")).not.toContain("runs “Work”");
});

test("the key card offers a failed build again and leaves a running sync alone", () => {
  const running = saved({ kind: "syncing", step: "writing", trigger: "manual", startedAt: 1, syncId: "sync" });
  expect(running).toContain("Writing to your Moonlander");
  expect(running).not.toContain("<button");
  const failed = saved({ kind: "behind", changes: 1, why: "failed", error: "build failed" });
  expect(failed).toContain("Saved");
  expect(failed).toContain("Build and flash");
  expect(failed).not.toContain("It is on your Moonlander.");
});

test("a proven board can retry an interrupted write but a failed build still opens the build screen", () => {
  const state = { kind: "behind", why: "failed", changes: 1, error: "Stopped" } as const;
  const last = {
    id: "sync", trigger: "manual", status: "failed", step: "writing", revisionId: "new", startedAt: 1,
    finishedAt: 2, failure: "flash", error: "Stopped", timings: { waitMs: null, buildMs: null, flashMs: null, totalMs: null },
  } as const;
  expect(saved(state, "new", "daily", last, true, true)).toContain("Retry sync");
  expect(saved(state, "new", "daily", last, false, true)).not.toContain("Retry sync");
  expect(saved(state, "old", "daily", last, true, true)).not.toContain("Retry sync");
  expect(saved(state, "new", "daily", last, true, false)).not.toContain("Retry sync");
  expect(saved(state, "new", "daily", { ...last, failure: "build" }, true, true)).toContain("Build and flash");
  expect(saved(state, "new", "daily", { ...last, errorCode: "flash_tool_missing" }, true, true)).not.toContain("Retry sync");
});

test("editing while an older version writes does not attribute that write to the new key", () => {
  const state = { kind: "syncing", step: "writing", trigger: "manual", startedAt: 1, syncId: "sync" } as const;
  const last = {
    id: "sync", trigger: "manual", status: "flashing", step: "writing", revisionId: "old", startedAt: 1,
    finishedAt: null, failure: null, error: null, timings: { waitMs: null, buildMs: null, flashMs: null, totalMs: null },
  } as const;
  expect(saved(state, "new", "daily", last)).toContain("An earlier version is still syncing.");
  expect(saved(state, "new", "daily", { ...last, revisionId: "new" })).toContain("Writing to your Moonlander");
});

test("the cap names the actual step and only confirms a live matching board", () => {
  for (const [step, label] of [["building", "Building firmware"], ["restarting", "Restarting your Moonlander"], ["writing", "Writing to your Moonlander"], ["verifying", "Checking your Moonlander"]] as const) {
    const running = saved({ kind: "syncing", step, trigger: "manual", startedAt: 1, syncId: "sync" });
    expect(running).toContain(label);
    expect(running).toContain(`data-phase="${step}"`);
    expect(running).not.toContain("Verified");
    expect(running).not.toContain("<button");
  }
  const disconnected = saved({ kind: "in_sync" }, "new", "daily", null, false);
  expect(disconnected).toContain("reconnect");
  expect(disconnected).not.toContain("Verified");
  expect(saved({ kind: "in_sync" })).toContain("Verified");
});

test("one-step sync is available only when the current board has already proved it can do it", () => {
  const state = { kind: "behind", why: "paused", changes: 1, error: null } as const;
  expect(saved(state, "new", "daily", null, true, true)).toContain("Sync now");
  expect(saved(state)).toContain("Build and flash");
  expect(saved(state, "old", "daily", null, true, true)).not.toContain("Sync now");
  expect(saved(state, "new", "work", null, true, true)).not.toContain("Sync now");
  expect(saved({ kind: "needs_hand", instruction: "Use the keyboard", reason: "test" })).toContain("Show steps");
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
