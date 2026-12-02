// PR #365 review: off a Mac the MacBook's sync popover holds only words (D-673), so opening it left focus on the pill and Tab skipped it.
import { expect, test } from "bun:test";
import { BoardSyncSchema, type BoardSync } from "../../src/api/http.ts";
import { SyncStatus } from "../../src/web/sync/SyncStatus.tsx";
import type { SyncApi } from "../../src/web/sync/useSync.ts";
import { NEEDS_MAC } from "../../src/web/sync/words.ts";
import { act, mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

const macbook = (over: Partial<BoardSync>): BoardSync => BoardSyncSchema.parse({
  boardId: "apple/macbook-ansi", boardName: "MacBook keyboard (ANSI)", remapper: true, layoutId: "lay_1", layoutName: "main", headRevisionId: "rev_1",
  otherLayouts: 0, state: { kind: "not_connected" }, auto: { on: false, choice: null, paused: false, proven: false, provenAt: null, dueAt: null }, last: null, ...over,
});
const sync = (board: BoardSync) => ({ token: "t", boards: [board], replaceAsk: null }) as unknown as SyncApi;

test("off a Mac, opening the MacBook's sync popover puts focus on its words", async () => {
  await mount(<SyncStatus sync={sync(macbook({ needsMac: true }))} layoutId="lay_1" layoutName="main" boardId="apple/macbook-ansi" onOpenRelease={() => {}} onPutOn={() => {}} onUndo={() => {}} onOpenHistory={() => {}} />);
  await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="MacBook keyboard (ANSI) sync: Needs a Mac"]')?.click());
  expect(document.activeElement?.classList.contains("sync-detail")).toBe(true);
  expect(document.activeElement?.textContent).toContain(NEEDS_MAC.detail ?? "missing words");
});
