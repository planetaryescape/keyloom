// ⌘K commands (D-315): the typing lab and the config commands offered above "Ask keyloom" when the text names them.
import { describe, expect, test } from "bun:test";
import { defaultCommandIndex, matchCommands, type CommandContext } from "../../src/web/chat/commands.ts";

const ctx: CommandContext = {
  boardName: "Moonlander",
  currentId: "lay_sync",
  configs: [
    { id: "lay_sync", name: "synchronized", onKeyboard: true },
    { id: "lay_cmk", name: "Colemak", onKeyboard: false },
    { id: "lay_cmkdh", name: "Colemak DH", onKeyboard: false },
  ],
};
const kinds = (text: string, c: CommandContext = ctx) => matchCommands(text, c).map((m) => ("id" in m ? `${m.kind}:${m.id}` : m.kind));

describe("the typing lab", () => {
  test("an exercise named in Ask starts at the passage chooser for that exercise", () => {
    expect(matchCommands("Test my home row mods", ctx)).toMatchObject([{ kind: "lab", passage: "home-row-rolls" }]);
    expect(matchCommands("Test home row holds", ctx)).toMatchObject([{ kind: "lab", passage: "home-row-holds" }]);
    expect(matchCommands("How fast are my fingers", ctx)).toMatchObject([{ kind: "lab", passage: "finger-drill" }]);
    expect(matchCommands("Typing lab", ctx)[0]).not.toHaveProperty("passage");
  });

  test("opens from the words chapter 24 uses", () => {
    expect(kinds("typing lab")).toEqual(["lab"]);
    expect(kinds("test my home row mods")).toEqual(["lab"]);
    expect(kinds("how fast is each finger")).toEqual(["lab"]);
    expect(kinds("finger speed")).toEqual(["lab"]);
  });

  test("isn't offered for text about something else", () => {
    expect(kinds("make S hold for option")).toEqual([]);
    expect(kinds("x")).toEqual([]);
  });
});

describe("config commands", () => {
  test("New config", () => {
    expect(kinds("new config")).toEqual(["new-config"]);
    expect(kinds("make a new layout for steno")).toEqual(["new-config"]);
  });

  test("Switch to <config>, the longest name that's typed winning first", () => {
    expect(kinds("switch to colemak")).toEqual(["switch:lay_cmk"]);
    expect(kinds("colemak dh")).toEqual(["switch:lay_cmkdh", "switch:lay_cmk"]);
    // The config on screen isn't offered to switch to.
    expect(kinds("open synchronized")).toEqual([]);
    // A partial name still finds it when the text asks to switch.
    expect(kinds("switch to cole")).toEqual(["switch:lay_cmk", "switch:lay_cmkdh"]);
  });

  test("Put <config> on the keyboard, and not the one already on it", () => {
    const put = matchCommands("put colemak on the keyboard", ctx);
    expect(put.map((m) => m.kind)).toEqual(["put-on"]);
    expect(put[0]?.label).toBe("Put Colemak on your Moonlander");
    expect(kinds("put synchronized on the keyboard")).toEqual([]);
    // "this" is the config on screen, when it isn't the keyboard's.
    expect(kinds("put this on the keyboard", { ...ctx, currentId: "lay_cmk" })).toEqual(["put-on:lay_cmk"]);
  });
});

test("exact destinations open locally while questions stay in chat", () => {
  expect(kinds("settings")).toEqual(["settings"]);
  expect(kinds("Open model settings")).toEqual(["settings"]);
  expect(kinds("show my version history")).toEqual(["history"]);
  expect(kinds("library")).toEqual(["library"]);
  for (const name of ["Library", "Combos", "History", "Settings", "Review", "Proposals"]) {
    const current = { ...ctx, configs: [{ id: ctx.currentId, name, onKeyboard: true }] };
    expect(kinds(`open ${name}`, current)).toEqual([name.toLowerCase()]);
  }
  expect(kinds("open Library", { ...ctx, configs: [...ctx.configs, { id: "books", name: "Library", onKeyboard: false }] })).toEqual(["switch:books"]);
  expect(kinds("go to combos")).toEqual(["combos"]);
  expect(kinds("Are my combos reachable?")).toEqual([]);
  expect(kinds("Explain my settings")).toEqual([]);
});

describe("Enter in the command bar", () => {
  function enter(text: string, context = ctx) {
    const rows = matchCommands(text, context);
    const index = defaultCommandIndex(text, rows);
    return index === rows.length ? "ask" : rows[index]?.kind;
  }

  test("short questions keep Ask selected even when words match commands", () => {
    for (const question of [
      "Why is typing slow?", "Can I use Colemak?", "Where is Colemak?", "Should I switch to Colemak",
      "What does typing lab record", "Does Colemak have combos", "Test results?", "Typing lab？",
      "How do I test combos?", "Is my typing private?", "Why won't Colemak sync?", "How fast are my fingers?",
      "Could typing be easier", "Will Colemak help", "How can I test this",
    ]) {
      const rows = matchCommands(question, ctx);
      expect(rows.length).toBeGreaterThan(0);
      expect(defaultCommandIndex(question, rows)).toBe(rows.length);
    }
    expect(enter("Explain the typing test on this config")).toBe("ask");
  });

  test("intentional commands keep their shortcuts", () => {
    for (const command of ["typing lab", "how fast are my fingers", "How fast are my fingers.", "How fast are my fingers!", "test my home row mods"]) expect(enter(command)).toBe("lab");
    expect(enter("sync Colemak")).toBe("put-on");
    expect(enter("open Colemak")).toBe("switch");
    expect(enter("new config")).toBe("new-config");
  });

  test("explicit requests to watch someone type open the lab, including polite requests", () => {
    for (const request of [
      "Watch me type and suggest improvements",
      "Can you watch me type and suggest improvements?",
      "Please watch me type for a bit and suggest fixes.",
      "Watch my typing and suggest changes",
      "Can you watch how I type and give me suggestions?",
      "Watch me type and suggest improvements to my keyboard layout",
      "Please watch me typing and tell me how to improve.",
      "Watch me type and tell me what to fix",
      "Watch my typing and help me improve",
      "Could you watch me type and suggest better keys?",
      "Watch how I type and give feedback",
      "Watch me type and show me what to improve",
      "Watch my typing and tell me what to change",
    ]) expect(enter(request)).toBe("lab");

    for (const question of [
      "Can you watch my typing without saving it?",
      "Why does Keyloom need to watch me type?",
      "Watch me type and then move my Escape key",
      "Can you explain what watch me type means?",
      "Could you watch how I type and send the results to someone else?",
      "Can you watch me type and give me suggestions without recording?",
      "Watch my typing in other apps",
      "Watch my typing without saving it",
      "Don't watch my typing",
      "Watch my typing then change it automatically",
      "Watch me type and save my next password",
    ]) expect(enter(question)).toBe("ask");
  });

  test("review and proposals open locally unless another config has that name", () => {
    for (const name of ["review", "proposals"]) {
      for (const prefix of ["", "open ", "show my ", "go to the "]) {
        expect(enter(prefix + name)).toBe(name);
        expect(enter(prefix + name, { ...ctx, configs: [...ctx.configs, { name, id: name, onKeyboard: false }] })).toBe("switch");
      }
    }
    expect(enter("open board review")).toBe("review");
    for (const request of ["Review this config", "Please review this layout.", "Check this config"]) expect(enter(request)).toBe("review");
    expect(enter("Review this config?")).toBe("ask");
    expect(enter("Review this config and fix it")).toBe("ask");
    for (const request of [
      "What should I fix?", "Check my layout", "Review my keyboard layout", "Any problems with this layout?",
      "What can I improve on this keyboard?", "Show me what needs fixing", "Find issues with my layout",
      "What should I fix on my keyboard?", "review my layout",
    ]) expect(enter(request)).toBe("review");
    for (const request of [
      "What should I fix in my document?", "What should I fix about this code?",
      "What should I fix and flash now?", "Check my layout and switch to work",
    ]) expect(enter(request)).toBe("ask");
  });

  test("sync opens status for the active config or offers the existing confirmation for another one", () => {
    for (const request of ["Sync", "Sync now", "Retry sync", "Open keyboard status", "Show my sync status"]) {
      expect(kinds(request)).toEqual(["sync-status"]);
      expect(enter(request)).toBe("sync-status");
    }
    const other = { ...ctx, currentId: "lay_cmk" };
    expect(kinds("Sync now", other)).toEqual(["put-on:lay_cmk"]);
    expect(kinds("Open keyboard status", other)).toEqual(["sync-status"]);
    expect(kinds("Show sync status", { ...ctx, configs: [...ctx.configs, { name: "Sync status", id: "status", onKeyboard: false }] })).toEqual(["switch:status"]);
    expect(enter("Sync now?")).toBe("ask");
    expect(enter("Sync now and try again")).toBe("ask");
    expect(enter("Why won't this sync?")).toBe("ask");
  });
});
