import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { confirmedPositions, localReversal, reconcileSavedSlots } from "../../src/web/editor/saved-slots.ts";
import type { BoardSync } from "../../src/api/http.ts";
import { AfterApplyContext, AfterApplyNote } from "../../src/web/release/AfterApply.tsx";
import { KeySamples } from "../../src/web/keyboard/KeySample.tsx";
import { tinyBoard } from "../helpers/tiny.ts";

const activeRun = {
  id: "sync", trigger: "manual", status: "flashing", step: "writing", revisionId: "new", startedAt: 1,
  finishedAt: null, failure: null, error: null, timings: { waitMs: null, buildMs: null, flashMs: null, totalMs: null },
} as const;

function saved(state: BoardSync["state"], headRevisionId = "new", layoutId = "daily", last: BoardSync["last"] = null, live = true, proven = false, completed?: "undo" | "redo") {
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
      <AfterApplyNote board={board} onOpenRelease={noop} compact
        history={completed ? { completed, direction: completed === "undo" ? "redo" : "undo", busy: false, run: noop } : null} />
    </AfterApplyContext.Provider>,
  );
}

test("the saved change marks the actual keys on both hands of the board", () => {
  const keys = [0, 1, 4, 5].map((x) => ({ x, y: 0, w: 1, h: 1, r: x < 4 ? -9 : 9, rx: 0, ry: 0 }));
  const html = renderToStaticMarkup(
    <KeySamples board={tinyBoard} keys={keys} lights={undefined} tone={null}>
      <AfterApplyNote board={{ firmware: "qmk", name: "Moonlander" }} positions={[0, 3]} onOpenRelease={() => {}} compact />
    </KeySamples>,
  );
  expect(html).toContain('aria-label="2 keys marked"');
  expect(html).toContain('data-point="0 3"');
  expect(html.match(/data-marked="true"/g)).toHaveLength(2);
  expect(html.match(/<rect /g)).toHaveLength(4);
  expect(html).toContain('rotate(-9 0 0)');
  expect(html).toContain('rotate(9 0 0)');
});

test("a reversed edit offers the opposite action even while the keyboard still reports the previous version", () => {
  const state = { kind: "in_sync" } as const;
  const undone = saved(state, "old", "daily", null, true, true, "undo");
  expect(undone).toContain("Undone here");
  expect(undone).toContain("Redo</button>");
  expect(undone).toContain("Checking the latest change.");
  expect(undone).not.toContain("Verified");
  const redone = saved(state, "old", "daily", null, true, true, "redo");
  expect(redone).toContain("Redone here");
  expect(redone).toContain("Undo</button>");
  const confirmed = saved(state, "new", "daily", null, true, true, "undo");
  expect(confirmed).toContain("Verified");
  expect(confirmed).toContain("Redo</button>");
});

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
  const running = saved({ kind: "syncing", step: "writing", trigger: "manual", startedAt: 1, syncId: "sync" }, "new", "daily", activeRun);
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

test("a completed write that needs checking never offers an immediate repeat from the saved key", () => {
  const state = { kind: "behind", why: "failed", changes: null, error: "No reply" } as const;
  const last = { ...activeRun, status: "failed", finishedAt: 2, failure: "flash", errorCode: "not_confirmed", buildId: "b", flashId: "f" } as const;
  const receipt = (run: BoardSync["last"]) => saved(state, "new", "daily", run, true, true);
  expect(receipt(last)).toContain("Firmware written");
  expect(receipt(last)).toContain("Verify…");
  expect(receipt(last)).not.toContain("Retry sync");
  expect(receipt({ ...last, flashId: null })).toContain("Show steps");
  expect(receipt({ ...last, revisionId: "old" })).toContain("An earlier sync failed");
  expect(receipt({ ...last, revisionId: "old" })).not.toContain("Verify…");
  expect(receipt({ ...last, failure: "verify", errorCode: null })).toContain("Show steps");
  expect(saved(state, "old", "daily", last, true, true)).toContain("Checking the latest change");
  expect(saved(state, "new", "work", last, true, true)).not.toContain("Verify…");
});

test("editing while an older version writes does not attribute that write to the new key", () => {
  const state = { kind: "syncing", step: "writing", trigger: "manual", startedAt: 1, syncId: "sync" } as const;
  const last = { ...activeRun, revisionId: "old" };
  expect(saved(state, "new", "daily", last)).toContain("An earlier version is still syncing.");
  expect(saved(state, "new", "daily", { ...last, revisionId: "new" })).toContain("Writing to your Moonlander");
});

test("the cap names the actual step and only confirms a live matching board", () => {
  for (const [step, label] of [["building", "Building firmware"], ["restarting", "Restarting your Moonlander"], ["writing", "Writing to your Moonlander"], ["verifying", "Checking your Moonlander"]] as const) {
    const running = saved({ kind: "syncing", step, trigger: "manual", startedAt: 1, syncId: "sync" }, "new", "daily", {
      ...activeRun, step, status: step === "building" ? "building" : "flashing",
    });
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

test("undoing a local edit restores the marks from before that edit, including a key changed twice", () => {
  const a = { layerId: "base", position: 1 };
  const b = { layerId: "base", position: 2 };
  const c = { layerId: "other", position: 2 };
  const original = [a, c];
  const edited = [a, b, c];
  const pending = { visible: edited, awaiting: { from: "edit", revisionId: "undo", slots: [a, b], restore: original } };
  expect(reconcileSavedSlots(pending, "edit", false)).toBe(pending);
  expect(reconcileSavedSlots(pending, "another", false)).toEqual({ visible: edited });
  expect(reconcileSavedSlots(pending, "undo", true)).toEqual({ visible: [] });
  const undone = reconcileSavedSlots(pending, "undo", false);
  expect(undone).toEqual({ visible: original });
  const redo = { ...undone, awaiting: { from: "undo", revisionId: "redo", slots: [a, b], restore: edited } };
  expect(reconcileSavedSlots(redo, "redo", false)).toEqual({ visible: edited });
  expect(reconcileSavedSlots({ ...pending, awaiting: { ...pending.awaiting, restore: [] } }, "undo", false)).toEqual({ visible: [] });
});

test("a reversal stays pending if the last edit may already be on the keyboard", () => {
  const current = { headRevisionId: "edit", layoutId: "daily", state: { kind: "not_connected" }, last: null } as const;
  const local = (sync: Parameters<typeof localReversal>[0], live = true) => localReversal(sync, live, "daily", "edit");
  expect(local(current)).toBe(true);
  expect(local({ ...current, state: { kind: "behind" } })).toBe(true);
  expect(local(current, false)).toBe(false);
  expect(local({ ...current, headRevisionId: "earlier" })).toBe(false);
  expect(local({ ...current, state: { kind: "in_sync" } })).toBe(false);
  expect(local({ ...current, state: { kind: "syncing" } })).toBe(false);
  expect(local({ ...current, last: { revisionId: "edit" } })).toBe(false);
});

test("a missing, unrelated or finished run cannot light up the latest edit", () => {
  const state = { kind: "syncing", step: "writing", trigger: "manual", startedAt: 1, syncId: "sync" } as const;
  for (const last of [null, { ...activeRun, id: "older" }, { ...activeRun, status: "succeeded" as const, finishedAt: 2 }]) {
    const view = saved(state, "new", "daily", last);
    expect(view).toContain("Checking which version is syncing.");
    expect(view).not.toContain("Writing to");
    expect(view).not.toContain("<button");
  }
});

test("a delayed failure cannot offer to retry a newer edit, but a physical prompt stays visible", () => {
  const stale = saved({ kind: "behind", why: "failed", changes: 1, error: "Failed" }, "old");
  expect(stale).toContain("Checking the latest change.");
  expect(stale).not.toContain("<button");
  expect(saved({ kind: "needs_hand", instruction: "Connect both halves", reason: "" }, "old")).toContain("Show steps");
});

test("one confirmed version includes the whole pending batch, once per position on this layer", () => {
  const a = { layerId: "base", position: 5 };
  const b = { layerId: "base", position: 6 };
  const c = { layerId: "nav", position: 7 };
  const saved = { revisionId: "new", slots: [b, c], prior: [a, b] };
  expect([...confirmedPositions(saved, "base")]).toEqual([5, 6]);
  expect([...confirmedPositions(saved, "nav")]).toEqual([7]);
  expect(confirmedPositions(saved, "symbols").size).toBe(0);
  expect([...confirmedPositions({ ...saved, slots: [...saved.slots, { layerId: "nav", position: 5 }] })]).toEqual([5, 6, 7]);
  expect([...confirmedPositions({ ...saved, restore: [a] })]).toEqual([5]);
  expect(confirmedPositions({ ...saved, restore: [a] }, "nav").size).toBe(0);
  expect(confirmedPositions({ ...saved, restore: [] }).size).toBe(0);
});

test("the saved key shows the measured time only for its own successful sync", () => {
  const last = { ...activeRun, status: "succeeded" as const, finishedAt: 55_100, timings: { ...activeRun.timings, totalMs: 55_000 } };
  const state = { kind: "in_sync" } as const;
  expect(saved(state, "new", "daily", last)).toContain("On your Moonlander in 55 s.");
  expect(saved(state, "new", "daily", { ...last, revisionId: "old" })).not.toContain("55 s");
});
