import { expect, spyOn, test } from "bun:test";
import type { Slot } from "../../src/layout/change.ts";
import { ChatPanel } from "../../src/web/chat/ChatPanel.tsx";
import type { ChatDrafts } from "../../src/web/chat/useChat.ts";
import { matchCommands, type Command } from "../../src/web/chat/commands.ts";
import { act, mount, setUpDom, type } from "../helpers/dom.tsx";
import { loadFixture } from "../server/fixture.ts";

await setUpDom();

const fixture = await loadFixture();
const draftInput = 'textarea[aria-label="Message to keyloom"]';
const explicitWatch = "Can you watch me type and suggest improvements?";

async function enter() {
  await act(async () => document.querySelector(draftInput)?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
}

async function modelOff({ blocked = false, kanata = false, selected = false, drafts = [], draftSlots = drafts }: {
  blocked?: boolean;
  kanata?: boolean;
  selected?: boolean;
  drafts?: ChatDrafts;
  draftSlots?: Slot[];
} = {}) {
  const paths: string[] = [];
  const calls: string[] = [];
  const realFetch = globalThis.fetch;
  const route = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const path = String(input);
    if (init?.method === "POST") paths.push(path);
    if (path === "/api/chat/provider") return Response.json({
      active: { provider: "anthropic", model: "example", effort: "default" },
      lockedBy: "--provider",
      keyStore: "keychain",
      providers: [{ id: "anthropic", label: "Anthropic", defaultModel: "example", ready: false, setup: "Add a key", command: "fixture" }],
    });
    return realFetch(input, init);
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(route, { preconnect: realFetch.preconnect }));
  try {
    await mount(
      <ChatPanel
        variant="bar"
        token="fixture"
        layoutRef="daily"
        configName="Daily"
        layout={fixture.document}
        board={kanata ? { ...fixture.board, firmware: "kanata" } : fixture.board}
        revisionId={fixture.revision.id}
        onHighlightDecision={() => {}}
        selection={selected ? { layerId: "base", positions: [0] } : null}
        onRemoveKey={() => {}}
        onOpenKey={(position, layerId) => calls.push(`open ${layerId} ${position}`)}
        onClearSelection={() => calls.push("clear selection")}
        onRestoreSelection={() => {}}
        pinnedId={null}
        onPreview={() => {}}
        onPin={() => {}}
        onApplied={async () => {}}
        onOpenRelease={() => {}}
        drafts={drafts}
        commands={{
          draftSlots,
          layerId: fixture.document.layers[0]?.id,
          find: (text) => matchCommands(text, { configs: [], currentId: "daily", boardName: fixture.board.name }).filter((command) => !kanata || command.kind !== "lab"),
          run: (command: Command) => { calls.push(command.kind); return !blocked; },
          reviewDetail: "1 problem",
        }}
      />,
    );
  } catch (error) {
    fetch.mockRestore();
    throw error;
  }
  return { calls, paths, restore: () => fetch.mockRestore() };
}

test("the words on Review and Sync open their local screens without sending a message", async () => {
  const chat = await modelOff();
  try {
    await type(draftInput, "Review this config");
    await enter();
    await type(draftInput, "Sync now");
    await enter();
    expect(chat.calls).toEqual(["review", "sync-status"]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("a named edit shows both caps and opens the editor without a provider, a save or a message", async () => {
  const chat = await modelOff();
  try {
    const request = "Change Q to R";
    await type(draftInput, request);
    expect(document.querySelector(".move-match")?.textContent).toContain("Remap");
    expect(Array.from(document.querySelectorAll(".move-match-key strong"), (el) => el.textContent)).toEqual(["Q", "R"]);
    await act(async () => document.querySelector(draftInput)?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true })));
    expect(chat.calls).toEqual([]);
    await enter();
    expect(chat.calls).toEqual(["remap"]);
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe("");
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("a parked edit shows the before and after keys and returns to its own layer without sending the message", async () => {
  const chat = await modelOff({ drafts: [{ layerId: "base", position: 16, binding: { kind: "key", code: "R" } }] });
  try {
    await type(draftInput, "Swap Q and W");
    expect(document.querySelector(".move-match")).toBeNull();
    const resume = document.querySelector<HTMLButtonElement>(".composer-drafts button");
    expect(resume?.textContent).toContain("Resume Q → R");
    expect(resume?.textContent).toContain("Base");
    await act(() => resume?.click());
    expect(chat.calls).toEqual(["open base 16"]);
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe("Swap Q and W");
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("an unfinished hold can be reopened even though it has no binding to send", async () => {
  const chat = await modelOff({ draftSlots: [{ layerId: "numbers", position: 10 }] });
  try {
    await type(draftInput, "Change Q to R");
    expect(document.querySelector(".move-match")).toBeNull();
    const resume = document.querySelector<HTMLButtonElement>(".composer-drafts button");
    expect(resume?.textContent).toContain("Numbers · Incomplete");
    await act(() => resume?.click());
    expect(chat.calls).toEqual(["open numbers 10"]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("the draft stays in Ask when the editor cannot open", async () => {
  const chat = await modelOff({ blocked: true });
  try {
    const request = "Change Q to Left Arrow";
    await type(draftInput, request);
    await enter();
    expect(chat.calls).toEqual(["remap"]);
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe(request);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("local actions come before model setup and can open a current review without a provider", async () => {
  const chat = await modelOff();
  try {
    const actions = document.querySelector('nav[aria-label="For this config"]');
    const setup = document.querySelector("details summary");
    expect(actions?.textContent).toContain("1 problem");
    expect(actions?.textContent).toContain("Typing lab");
    expect(setup?.textContent).toContain("Set up a model to chat");
    expect(setup?.closest("details")?.open).toBe(false);
    expect(setup && ((actions?.compareDocumentPosition(setup) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
    await act(async () => actions?.querySelector("button")?.click());
    expect(chat.calls).toEqual(["review"]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("a watch request uses the local lane and keeps selected keys when navigation is refused", async () => {
  const chat = await modelOff({ blocked: true, selected: true });
  try {
    await type(draftInput, explicitWatch);
    await enter();
    expect(chat.calls).toEqual(["lab"]);
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe(explicitWatch);
    expect(document.querySelector('[aria-label="Keys sent with your next message"]')).toBeTruthy();
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("the composer button can open the lab with a model off", async () => {
  const chat = await modelOff();
  try {
    await type(draftInput, explicitWatch);
    const submit = document.querySelector<HTMLButtonElement>(".composer-submit");
    expect(submit?.getAttribute("aria-label")).toBe("Typing lab");
    expect(submit?.disabled).toBe(false);
    await act(async () => submit?.click());
    expect(chat.calls).toEqual(["lab"]);
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe("");
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("the MacBook explains that it cannot record and keeps the explicit watch request local", async () => {
  const chat = await modelOff({ kanata: true });
  try {
    expect(document.querySelector('nav[aria-label="For this config"]')?.textContent).not.toContain("Typing lab");
    await type(draftInput, explicitWatch);
    await enter();
    expect(document.body.textContent).toContain("cannot record typing from this keyboard");
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe(explicitWatch);
    expect(chat.calls).toEqual([]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});
