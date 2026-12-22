import { expect, test } from "bun:test";
import { BoardSyncSchema, type BoardSync } from "../../src/api/http.ts";
import { useRef } from "react";
import { useToasts } from "../../src/web/shell/Toasts.tsx";
import { syncLine } from "../../src/web/sync/words.ts";
import { useSyncToasts } from "../../src/web/sync/useSyncToasts.ts";
import { mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

const report = (state: BoardSync["state"]) => BoardSyncSchema.parse({
  boardId: "zsa/moonlander", boardName: "Moonlander", layoutId: "daily", layoutName: "Daily",
  headRevisionId: "saved", otherLayouts: 1, state, last: null,
  auto: { on: true, choice: true, paused: false, proven: true, provenAt: 1, dueAt: null },
});
const writing = [report({ kind: "syncing", step: "writing", syncId: "run", startedAt: 1, trigger: "auto" })];
const confirmed = [report({ kind: "in_sync" })];

function Screen({ boards, revisionId = "saved", layoutId = "daily", live = true, inline = false }: {
  boards: BoardSync[];
  revisionId?: string;
  layoutId?: string;
  live?: boolean;
  inline?: boolean;
}) {
  const { toasts, show, dismiss } = useToasts();
  const receipt = useRef<HTMLDivElement>(null);
  const page = { receipt, boardId: "zsa/moonlander", layoutId, revisionId, openBoard() {}, openConfig() {} };
  const remapperSetup = { openSettings: async () => { throw new Error("Unexpected settings request"); } };
  useSyncToasts({ boards, live, error: null, remapperSetup }, { show, dismiss }, {}, page);
  return <>{inline && <div ref={receipt} data-phase={boards[0]?.state.kind === "behind" ? "attention" : "confirmed"} />}<output>{toasts.map((toast) => toast.message).join(" ")}</output></>;
}

const message = () => document.querySelector("output")?.textContent;

test("the request to verify a completed write appears once, even with the key card open", async () => {
  const failed = report({ kind: "behind", changes: null, why: "failed", error: "No reply" });
  failed.last = {
    id: "run", status: "failed", step: "done", trigger: "auto", revisionId: "saved", startedAt: 1, finishedAt: 2,
    failure: "flash", error: "No reply", errorCode: "not_confirmed", buildId: "b", flashId: "f",
    timings: { waitMs: null, buildMs: null, flashMs: null, totalMs: null },
  };
  const { render } = await mount(<Screen boards={writing} />);
  await render(<Screen boards={[failed]} inline />);
  expect(message()).toBe("");
  await render(<Screen boards={writing} />);
  await render(<Screen boards={[failed]} />);
  expect(message()).toBe("Couldn't verify your Moonlander");
});

test("Undo removes the success notice before the next device report arrives", async () => {
  const { render } = await mount(<Screen boards={writing} />);
  await render(<Screen boards={confirmed} />);
  expect(message()).toBe("On your Moonlander");
  await render(<Screen boards={confirmed} revisionId="undone" />);
  expect(message()).toBe("");
});

test("another revision or config cannot announce that the visible one is on the keyboard", async () => {
  const { render } = await mount(<Screen boards={writing} revisionId="new" />);
  await render(<Screen boards={confirmed} revisionId="new" />);
  expect(message()).toBe("");
  await render(<Screen boards={writing} layoutId="other" />);
  await render(<Screen boards={confirmed} layoutId="other" />);
  expect(message()).toBe("");
});

test("disconnect clears a matching notice and reconnect does not replay it", async () => {
  const { render } = await mount(<Screen boards={writing} />);
  await render(<Screen boards={confirmed} />);
  expect(message()).toBe("On your Moonlander");
  await render(<Screen boards={confirmed} live={false} />);
  expect(message()).toBe("");
  await render(<Screen boards={confirmed} />);
  expect(message()).toBe("");
});

test("a failed sync clears when the person saves a newer revision and stays clear on a late report", async () => {
  const failed = [report({ kind: "behind", changes: 1, why: "failed", error: "Sync failed" })];
  const { render } = await mount(<Screen boards={writing} />);
  await render(<Screen boards={failed} />);
  expect(message()).toContain("Couldn't put the change");
  await render(<Screen boards={failed} revisionId="next" />);
  expect(message()).toBe("");
  await render(<Screen boards={writing} revisionId="next" />);
  await render(<Screen boards={failed} revisionId="next" />);
  expect(message()).toBe("");
  await render(<Screen boards={[report({ kind: "needs_hand", reason: "", instruction: "Connect both halves" })]} revisionId="next" />);
  expect(message()).toBe("Your Moonlander needs a hand");
});

test("keyboard status withholds stale actions and keeps the unplug warning for an unidentified write", () => {
  const failed = report({ kind: "behind", changes: 1, why: "failed", error: "Sync failed" });
  expect(syncLine(failed, "daily", "next")).toMatchObject({ tone: "busy", action: null });
  expect(syncLine(failed, "daily", "saved").action?.id).toBe("sync_now");
  const busy = syncLine(writing[0]!, "daily", "saved");
  expect(busy.detail).toContain("Checking which version is syncing.");
  expect(busy.detail).toContain("Don't unplug");
});

test("an inline confirmation takes the place of the popup only for the keyboard in view", async () => {
  const { render } = await mount(<Screen boards={writing} inline />);
  await render(<Screen boards={confirmed} inline />);
  expect(message()).toBe("");
  const other = { boardId: "moergo/glove80", boardName: "Glove80" };
  await render(<Screen boards={writing.map((r) => ({ ...r, ...other }))} inline />);
  await render(<Screen boards={confirmed.map((r) => ({ ...r, ...other }))} inline />);
  expect(message()).toBe("On your Glove80");
});
