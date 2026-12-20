import { expect, spyOn, test } from "bun:test";
import { createRef } from "react";
import { CheckRequestSchema } from "../../src/api/http.ts";
import type { ChangeOp, Slot } from "../../src/layout/change.ts";
import type { Layout } from "../../src/layout/schema.ts";
import { reviewChecks } from "../../src/validation/review-checks.ts";
import { validate } from "../../src/validation/validate.ts";
import type { ReviewItem } from "../../src/validation/review-item.ts";
import { ChatPanel } from "../../src/web/chat/ChatPanel.tsx";
import type { ChatDrafts } from "../../src/web/chat/useChat.ts";
import { matchCommands, type Command } from "../../src/web/chat/commands.ts";
import type { KeyMove, PickKey } from "../../src/web/chat/key-move.ts";
import { act, mount, setUpDom, type } from "../helpers/dom.tsx";
import { loadFixture } from "../server/fixture.ts";

await setUpDom();

const fixture = await loadFixture();
const draftInput = 'textarea[aria-label="Message to keyloom"]';
const explicitWatch = "Can you watch me type and suggest improvements?";

async function enter() {
  await act(async () => document.querySelector(draftInput)?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
}

async function localChat({ ready = false, blocked = false, kanata = false, selected = false, drafts = [], draftSlots = drafts, layout = fixture.document, reviewItem }: {
  ready?: boolean;
  blocked?: boolean;
  kanata?: boolean;
  selected?: boolean;
  drafts?: ChatDrafts;
  draftSlots?: Slot[];
  layout?: Layout;
  reviewItem?: ReviewItem;
} = {}) {
  const paths: string[] = [];
  const calls: string[] = [];
  const checked: ChangeOp[][] = [];
  const moves: KeyMove[] = [];
  const highlights: (number | readonly number[] | null)[] = [];
  const pickKey = createRef<PickKey>();
  const edits: number[] = [];
  const realFetch = globalThis.fetch;
  const route = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const path = String(input);
    if (init?.method === "POST") paths.push(path);
    if (path === "/api/layouts/daily/check") {
      const body = CheckRequestSchema.parse(JSON.parse(String(init?.body)));
      checked.push(body.ops);
      return Response.json({ validation: validate(fixture.board, layout, body.ops) });
    }
    if (path === "/api/chat/provider") return Response.json({
      active: { provider: "anthropic", model: "example", effort: "default" },
      lockedBy: "--provider",
      keyStore: "keychain",
      providers: [{ id: "anthropic", label: "Anthropic", defaultModel: "example", ready, setup: "Add a key", command: "fixture" }],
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
        layout={layout}
        board={kanata ? { ...fixture.board, firmware: "kanata" } : fixture.board}
        revisionId={fixture.revision.id}
        onHighlightDecision={() => {}}
        selection={selected ? { layerId: "base", positions: [0] } : null}
        onRemoveKey={() => {}}
        onOpenKey={(position, layerId) => calls.push(`open ${layerId} ${position}`)}
        onShowLayer={(id) => calls.push(`layer ${id}`)}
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
          layerId: layout.layers[0]?.id,
          find: (text) => matchCommands(text, { configs: [], currentId: "daily", boardName: fixture.board.name }).filter((command) => !kanata || command.kind !== "lab"),
          run: (command: Command) => {
            calls.push(command.kind);
            if (command.kind === "key-move") moves.push(command);
            if (command.kind === "remap") edits.push(command.from);
            return !blocked;
          },
          pickKey,
          showMove: (move) => highlights.push(move?.kind === "choose-key" ? move.positions : move?.from ?? null),
          reviewDetail: "1 problem",
          reviewItem,
        }}
      />,
    );
  } catch (error) {
    fetch.mockRestore();
    throw error;
  }
  return { calls, paths, highlights, edits, checked, moves, pickKey, restore: () => fetch.mockRestore() };
}

async function choiceKey(key: string, repeat = false) {
  const event = new window.KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true });
  await act(async () => document.activeElement?.dispatchEvent(event));
  expect(event.defaultPrevented).toBe(true);
}

for (const direct of [true, false]) {
  test(direct ? "Ask copies just the requested hold without a provider" : "switching from the whole key to its hold checks the new preview before saving", async () => {
    const chat = await localChat({ ready: !direct });
    try {
      const phrase = direct ? "Copy D's hold to W" : "Copy D to W";
      await type(draftInput, phrase);
      expect(document.querySelector(".bar-command")?.textContent).toContain(direct ? "Preview hold" : "Preview copy");
      expect(chat.highlights.at(-1)).toBe(33);
      await enter();
      const button = () => document.querySelector<HTMLButtonElement>('dialog button[type=submit]');
      if (!direct) {
        const hold = document.querySelector<HTMLButtonElement>(".move-hold-choice");
        expect(hold?.textContent).toContain("Left Command");
        await act(async () => hold!.click());
      }
      expect(chat.checked.map((ops) => ops[0]?.op)).toEqual(direct ? ["copyHold"] : ["setBinding", "copyHold"]);
      expect(chat.checked.at(-1)).toEqual([{ op: "copyHold", from: { layerId: "base", position: 33 }, to: { layerId: "base", position: 18 } }]);
      expect(document.querySelector(".move-preview-row")?.textContent).toContain("Tap W, hold Left Command");
      expect(button()?.textContent).toBe("Copy hold");
      expect(chat.calls).toEqual([]);
      await act(async () => button()!.click());
      expect(chat.moves).toEqual([expect.objectContaining({ mode: "copyHold", from: 33, to: 18 })]);
      expect(chat.calls).toEqual(["key-move"]);
      expect(chat.paths).toEqual(Array(direct ? 1 : 2).fill("/api/layouts/daily/check"));
      expect(document.querySelectorAll(".move-preview").length).toBe(0);
      expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe("");
    } finally {
      chat.restore();
    }
  });
}

test("a pair on another layer offers a visit before a preview and keeps the request", async () => {
  const chat = await localChat();
  try {
    const phrase = "Swap Left and Right";
    await type(draftInput, phrase);
    const button = document.querySelector<HTMLButtonElement>('.key-choices [data-layer="nav"]');
    expect(button?.textContent).toContain("Nav");
    expect(document.querySelector(".composer-submit")?.getAttribute("aria-label")).toBe("Choose a layer");
    await enter();
    expect(document.activeElement).toBe(button);
    await choiceKey("Enter", true);
    expect(chat.calls).toEqual([]);
    await act(() => button?.click());
    expect(chat.calls).toEqual(["layer nav"]);
    expect(document.activeElement).toBe(document.querySelector(draftInput));
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe(phrase);
    expect(chat.paths).toEqual([]);
    expect(chat.highlights).toEqual([]);
  } finally {
    chat.restore();
  }
});

for (const ready of [false, true]) {
  test(`examples point at the real keys and fill the composer without sending, chat ready ${ready}`, async () => {
    const chat = await localChat({ ready });
    try {
      const first = document.querySelector<HTMLButtonElement>('[aria-label="Try a command"] button');
      expect(first?.textContent).toContain("Where is Left Arrow?");
      expect(document.querySelector("details summary")?.textContent).toBe(ready ? "More ideas" : "Set up chat");
      await act(async () => first?.focus());
      expect(chat.highlights.at(-1)).toEqual([62, 38]);
      await act(async () => first?.click());
      expect(document.activeElement).toBe(document.querySelector(draftInput));
      expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe("Where is Left Arrow?");
      expect(document.querySelector(".shortcut-keys")?.textContent).toContain("Left arrow");
      expect(chat.highlights.at(-1)).toEqual([62, 38]);
      const replay = document.querySelector<HTMLButtonElement>('button[aria-label="Replay shortcut"]');
      expect(replay).toBeTruthy();
      await act(async () => replay?.click());
      expect(chat.highlights.at(-1)).toEqual([62, 38]);
      await type(draftInput, "");
      expect(chat.highlights.at(-1)).toBeNull();
      expect(document.querySelector(".shortcut-demo")).toBeNull();
      expect(chat.paths).toEqual([]);
      expect(chat.calls).toEqual([]);
    } finally {
      chat.restore();
    }
  });
}

test("a question about another layer points to the keys to press, then opens the chosen key without sending", async () => {
  const chat = await localChat();
  try {
    await type(draftInput, "Find Left Arrow");
    const answer = document.querySelector<HTMLButtonElement>(".key-choices [data-layer=nav]");
    expect(answer?.textContent).toContain("Hold Nav and press H");
    expect(chat.highlights.at(-1)).toEqual([62, 38]);
    await enter();
    expect(document.activeElement).toBe(answer);
    await choiceKey("Escape");
    expect(document.activeElement).toBe(document.querySelector(draftInput));
    expect(chat.calls).toEqual([]);
    await act(() => answer?.click());
    expect(chat.calls).toEqual(["open nav 38"]);
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe("Find Left Arrow");
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("the highlighted switch can open a lookup in place and clearing the query removes the highlights", async () => {
  const chat = await localChat();
  try {
    await type(draftInput, "Where is Left Control?");
    const result = document.querySelector<HTMLButtonElement>(".key-choices [data-layer=base]");
    expect(result?.textContent).toContain("Hold A");
    const index = Number(result?.dataset.position);
    await act(async () => { expect(chat.pickKey.current?.(index)).toBe(true); });
    expect(chat.calls).toEqual([`open base ${index}`]);
    await type(draftInput, "");
    expect(chat.highlights.at(-1)).toBeNull();
    expect(chat.pickKey.current).toBeNull();
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("trying an absent output is optional, reversible and only stages the key the user chooses", async () => {
  const chat = await localChat();
  try {
    await type(draftInput, "Where is F23?");
    await enter();
    const start = () => document.querySelector<HTMLButtonElement>(".key-choices .local-pair");
    expect(document.activeElement).toBe(start());
    expect(start()?.textContent).toContain("Try F23 on a key");
    expect(chat.highlights).toEqual([]);
    await act(() => start()?.click());
    expect(start()?.textContent).toContain("Unassigned");
    expect(document.querySelectorAll(".key-choices button[data-position]")).toHaveLength(6);
    const more = document.querySelector<HTMLButtonElement>(".key-choices .local-pair:last-child");
    await act(() => more?.click());
    expect(document.activeElement).toBe(document.querySelectorAll(".key-choices button[data-position]").item(6));
    await choiceKey("Escape");
    expect(document.activeElement).toBe(start());
    expect(chat.highlights.at(-1)).toBeNull();
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe("Where is F23?");
    await act(() => start()?.click());
    await act(async () => { expect(chat.pickKey.current?.(62)).toBe(true); });
    expect(document.activeElement?.textContent).toContain("needs a manual edit");
    expect(chat.calls).toEqual([]);
    await act(async () => { expect(chat.pickKey.current?.(0)).toBe(true); });
    expect(chat.calls).toEqual(["remap"]);
    expect(chat.edits).toEqual([0]);
    expect(chat.paths).toEqual([]);
    expect(chat.pickKey.current).toBeNull();
  } finally {
    chat.restore();
  }
});

test("a missing match names the key and gives a way to select it without guessing", async () => {
  const chat = await localChat();
  try {
    await type(draftInput, "Swap Left and F23");
    const hint = document.querySelector(".chat-draft-hint")?.textContent;
    expect(hint).toContain("F23");
    expect(hint).toContain("Pick two keys");
    await type(draftInput, "Swap Left and Right?");
    expect(document.querySelector(".key-choices")).toBeNull();
    expect(document.querySelector(".chat-draft-hint")?.textContent).not.toContain("Left");
    expect(chat.paths).toEqual([]);
    expect(chat.calls).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("choosing between two Esc keys focuses each on the board and waits for a separate decision", async () => {
  const chat = await localChat();
  try {
    await type(draftInput, "Make Escape send Q");
    expect(document.querySelector(".choice-heading")?.textContent).toContain("Which Escape should send Q?");
    expect(document.querySelectorAll(".key-choices .local-pair")).toHaveLength(2);
    expect(document.querySelector(".composer-submit")?.getAttribute("aria-label")).toBe("Choose a key");
    expect(chat.highlights).toEqual([[3, 63]]);
    await enter();
    expect(chat.highlights.at(-1)).toBe(3);
    await choiceKey("Enter", true);
    await choiceKey("ArrowDown");
    expect(chat.highlights.at(-1)).toBe(63);
    expect(chat.calls).toEqual([]);
    await act(() => document.querySelector<HTMLButtonElement>(".local-pair:focus")?.click());
    expect(chat.edits).toEqual([63]);
    expect(chat.highlights.at(-1)).toBeNull();
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe("");
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("only marked keys answer the current question and the board stops accepting answers after the draft opens", async () => {
  const chat = await localChat();
  try {
    expect(chat.pickKey.current).toBeNull();
    await type(draftInput, "Change Escape to R");
    expect(chat.pickKey.current?.(16)).toBe(false);
    expect(chat.edits).toEqual([]);
    await act(() => { expect(chat.pickKey.current?.(63)).toBe(true); });
    expect(chat.edits).toEqual([63]);
    expect(chat.pickKey.current).toBeNull();
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("a source picked on the board lights every matching destination without picking a side", async () => {
  const chat = await localChat();
  try {
    await type(draftInput, "Copy Escape to Enter");
    await act(() => { expect(chat.pickKey.current?.(63)).toBe(true); });
    expect(document.activeElement).toBe(document.querySelector(".key-choices"));
    expect(chat.highlights.at(-1)).toEqual([41, 61]);
    expect(chat.pickKey.current?.(3)).toBe(false);
    await choiceKey("Escape");
    expect(chat.highlights.at(-1)).toBe(63);
    expect(chat.calls).toEqual([]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("an unsided output lights the chosen source and waits for a modifier before opening the editor", async () => {
  const chat = await localChat();
  try {
    await type(draftInput, "Change Escape to Control");
    await act(() => { expect(chat.pickKey.current?.(63)).toBe(true); });
    expect(chat.pickKey.current).toBeNull();
    expect(chat.highlights.at(-1)).toBe(63);
    const choices = document.querySelectorAll<HTMLButtonElement>(".key-choices .local-pair");
    expect(choices[0]?.textContent).toContain("Left Control");
    expect(choices[1]?.textContent).toContain("Right Control");
    await enter();
    await choiceKey("ArrowDown");
    await choiceKey("Enter", true);
    expect(chat.edits).toEqual([]);
    const right = choices.item(1);
    expect(document.activeElement).toBe(right);
    await act(() => right.click());
    expect(chat.edits).toEqual([63]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("Back returns to the chosen source, Escape preserves the request and a fresh request forgets the source", async () => {
  const chat = await localChat();
  try {
    await type(draftInput, "Copy Escape to Enter");
    await enter();
    await choiceKey("ArrowDown");
    const source = document.activeElement;
    await act(() => document.querySelector<HTMLButtonElement>(".local-pair:focus")?.click());
    expect(document.querySelector(".key-choices")?.getAttribute("aria-label")).toBe("Copy to which Enter?");
    expect(chat.highlights.at(-1)).toBe(41);
    await choiceKey("Escape");
    expect(document.activeElement?.getAttribute("data-position")).toBe(source?.getAttribute("data-position"));
    expect(chat.highlights.at(-1)).toBe(63);
    await choiceKey("Escape");
    expect(document.activeElement).toBe(document.querySelector(draftInput));
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe("Copy Escape to Enter");
    await enter();
    await act(() => document.querySelector<HTMLButtonElement>(".local-pair:focus")?.click());
    await type(draftInput, "Swap Escape and Enter");
    expect(document.querySelector(".key-choices")?.getAttribute("aria-label")).toBe("Which Escape?");
    expect(chat.calls).toEqual([]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("the words on Review and Sync open their local screens without sending a message", async () => {
  const chat = await localChat();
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
  const chat = await localChat();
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

test("a shortcut shows its action in words before Enter opens the key", async () => {
  const chat = await localChat();
  try {
    await type(draftInput, "Make Q send Cmd+Shift+4");
    const preview = document.querySelector(".move-match");
    expect(preview?.textContent).toContain("Shift + Command + 4");
    expect(preview?.textContent).toContain("a screenshot of an area");
    expect(chat.calls).toEqual([]);
    await enter();
    expect(chat.calls).toEqual(["remap"]);
    await type(draftInput, "What should I fix?");
    await enter();
    expect(chat.calls).toEqual(["remap", "review"]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("a parked edit shows the before and after keys and returns to its own layer without sending the message", async () => {
  const chat = await localChat({ drafts: [{ layerId: "base", position: 16, binding: { kind: "key", code: "R" } }] });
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
  const chat = await localChat({ draftSlots: [{ layerId: "numbers", position: 10 }] });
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
  const chat = await localChat({ blocked: true });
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
  const chat = await localChat();
  try {
    const actions = document.querySelector('nav[aria-label="For this config"]');
    const setup = document.querySelector("details summary");
    expect(actions?.textContent).toContain("1 problem");
    expect(actions?.textContent).toContain("Typing lab");
    expect(setup?.textContent).toContain("Set up chat");
    expect(setup?.closest("details")?.open).toBe(false);
    expect(setup && ((actions?.compareDocumentPosition(setup) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
    await act(async () => actions?.querySelector("button")?.click());
    expect(chat.calls).toEqual(["review"]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("a question needs an explicit choice before a related command runs without chat", async () => {
  const chat = await localChat();
  try {
    await type(draftInput, "Is my typing private?");
    expect(document.querySelector(".bar-command-label")?.textContent).toBe("Typing lab");
    expect(document.querySelector(".bar-command[aria-current=true]")).toBeNull();
    expect(document.querySelector(".bar-command:disabled")).toBeNull();
    await enter();
    expect(chat.calls).toEqual([]);
    await act(async () => document.querySelector<HTMLElement>(draftInput)?.focus());
    await choiceKey("ArrowDown");
    await choiceKey("ArrowDown");
    expect(document.querySelector(".bar-command[aria-current=true]")?.textContent).toContain("Typing lab");
    await enter();
    expect(chat.calls).toEqual(["lab"]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("a watch request uses the local lane and keeps selected keys when navigation is refused", async () => {
  const chat = await localChat({ blocked: true, selected: true });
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
  const chat = await localChat();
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

test("Review names the current finding before Enter without asking a provider", async () => {
  const chat = await localChat({ ready: true });
  try {
    await type(draftInput, "Review my layout");
    expect(document.querySelector("[data-review] .bar-command-detail")?.textContent).toBe("1 problem");
    expect(chat.calls).toEqual([]);
    await enter();
    expect(chat.calls).toEqual(["review"]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("Ask shows two real keys for a current roll hint and clears the example when the question changes", async () => {
  const layout = structuredClone(fixture.document);
  layout.layers[0]!.bindings[32] = { kind: "key", code: "S" };
  const reviewItem = reviewChecks(fixture.board, layout).items.find((item) => item.code === "homerow_same_hand_mods")!;
  const chat = await localChat({ ready: true, layout, reviewItem });
  try {
    await type(draftInput, "Review my layout");
    expect([...document.querySelectorAll(".br-roll-hint .cap-tap")].map((cap) => cap.textContent)).toEqual(["D", "S"]);
    expect(document.querySelector(".br-roll-hint")?.textContent).toContain("D can act as Left Command");
    await type(draftInput, "Typing lab");
    expect(document.querySelector(".br-roll-hint")).toBeNull();
    expect(chat.calls).toEqual([]);
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("a MacBook watch request stays local with chat connected and changing the question clears the review", async () => {
  const chat = await localChat({ ready: true, kanata: true });
  try {
    await type(draftInput, explicitWatch);
    await enter();
    expect(document.querySelector(".bar-command[aria-current=true]")?.textContent).toContain("Review saved layout");
    expect(chat.calls).toEqual([]);
    await enter();
    expect(chat.calls).toEqual(["review"]);
    await type(draftInput, explicitWatch);
    await enter();
    await type(draftInput, "Does this save my typing?");
    expect(document.querySelector(".chat-local-notice")).toBeNull();
    expect(document.querySelector("[data-review]")).toBeNull();
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});

test("the MacBook explains the missing timing data before offering a saved layout review", async () => {
  const chat = await localChat({ kanata: true });
  try {
    expect(document.querySelector('nav[aria-label="For this config"]')?.textContent).not.toContain("Typing lab");
    await type(draftInput, explicitWatch);
    await enter();
    expect(document.body.textContent).toContain("press and release times");
    expect(document.querySelector(".bar-command-label")?.textContent).toBe("Review saved layout");
    expect(document.querySelector(".bar-command-detail")?.textContent).toBe("1 problem");
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe(explicitWatch);
    await type(draftInput, "Typing lab");
    expect(document.querySelector(".bar-command-label")?.textContent).toBe("Typing options");
    await enter();
    expect(document.body.textContent).toContain("Review works without recording");
    expect(chat.calls).toEqual([]);
    await enter();
    expect(chat.calls).toEqual(["review"]);
    expect(document.querySelector<HTMLTextAreaElement>(draftInput)?.value).toBe("");
    expect(chat.paths).toEqual([]);
  } finally {
    chat.restore();
  }
});
