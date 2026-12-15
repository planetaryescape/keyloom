import { expect, test } from "bun:test";
import type { Binding } from "../../src/layout/schema.ts";
import { keyMove, keyRemap, moveAction, moveBetween, movePath } from "../../src/web/chat/key-move.ts";
import { physicalKeyName } from "../../src/web/card/card-words.ts";
import { defaultCommandIndex } from "../../src/web/chat/commands.ts";
import { key, none, tinyLayout } from "../helpers/workload.ts";

const layout = tinyLayout([key("Q"), key("W"), key("A"), key("A")], [key("R"), key("X"), key("Z"), none]);

test("a named remap opens a draft for the active layer and understands the same symbols as the key card", () => {
  const board = tinyLayout([key("CAPS_LOCK"), key("Q"), key("LEFT"), key("TAB")]);
  const request = (text: string) => keyRemap(text, board, "base", null);
  const change = request("Make Caps Lock Escape");
  expect(change).toMatchObject({ kind: "remap", from: 0, layerId: "base", binding: key("ESCAPE"), label: "Edit key" });
  expect(request(" Please   remap Caps Lock to KC_ESC! ")).toEqual(change);
  expect(request("Make Caps Lock send Esc")).toEqual(change);
  expect(request("Make Caps Lock act as Escape")).toEqual(change);
  expect(request("Set Tab to ⌫")).toMatchObject({ from: 3, binding: key("BACKSPACE") });
  expect(request("map Q to /")).toMatchObject({ from: 1, binding: key("SLASH") });
  expect(request("map Q to .")).toMatchObject({ from: 1, binding: key("DOT") });
  expect(request("map Q to 1")).toMatchObject({ from: 1, binding: key("N1") });
  expect(request("map Q to Numpad1")).toMatchObject({ from: 1, binding: key("KP_1") });
  const long = "Please change Left Arrow to Left Command";
  const edit = request(long)!;
  expect(edit).toMatchObject({ from: 2, binding: { kind: "modifier", mods: ["LGUI"] } });
  expect(defaultCommandIndex(long, [edit])).toBe(0);
  expect(movePath(null, edit, "head", "base")).toBe(edit);
  expect(movePath(null, edit, "head", "other")).toBeNull();
  expect(board.layers[0]?.bindings[2]).toEqual(key("LEFT"));
});

test("a tap change preserves the complete hold and never unwraps a compound or inherited action", () => {
  const hold: Binding = { kind: "holdTap", tap: { code: "S" }, hold: { mods: ["LSFT", "LCTL"] }, profileId: "home" };
  const keys = tinyLayout([
    hold,
    { kind: "holdTap", tap: { code: "A" }, hold: { layerId: "symbols" }, profileId: "thumb" },
    { kind: "holdTap", tap: { code: "", macroId: "hello" }, hold: { mods: ["LGUI"] }, profileId: "home" },
    { kind: "key", code: "D", mods: ["LALT"] }, { kind: "modifier", mods: ["LSFT", "LALT"] },
    { kind: "tapDance", tapDanceId: "dance" }, none,
  ], [{ kind: "transparent" }]);
  expect(keyRemap("Change S to X", keys, "base", null)?.binding).toEqual({ ...hold, tap: { code: "X" } });
  expect(keyRemap("change a to b", keys, "base", null)?.binding).toEqual({ kind: "holdTap", tap: { code: "B" }, hold: { layerId: "symbols" }, profileId: "thumb" });
  expect(keyRemap("Change S to Left Shift", keys, "base", null)).toBeNull();
  expect(keyRemap("Change S to X", keys, "symbols", null)).toBeNull();
  for (const i of [2, 3, 4, 5, 6, 7]) {
    expect(keyRemap("Make it Escape", keys, "base", { layerId: "base", positions: [i] })).toBeNull();
  }
});

test("only the selected key can answer 'this key' and a name cannot override selection", () => {
  const selected = { layerId: "base", positions: [3] };
  const edit = keyRemap("Make this key Escape", layout, "base", selected);
  expect(edit).toMatchObject({ from: 3, binding: key("ESCAPE") });
  expect(keyRemap("change it to Escape", layout, "base", selected)).toEqual(edit);
  expect(keyRemap("make this key Escape", layout, "base", null)).toBeNull();
  expect(keyRemap("change Q to Escape", layout, "base", selected)).toBeNull();
  expect(keyRemap("change this to Escape", layout, "symbols", selected)).toBeNull();
  expect(keyRemap("change it to Escape", layout, "base", { ...selected, positions: [1, 2] })).toBeNull();
});

test("questions, ambiguous keys, compound requests and unsupported outputs stay out of the editor", () => {
  for (const text of ["Change A to B", "Change Q to Q", "Change Q to W?", "Can you make Q Escape?", "Do not change Q to R", "Set Q to W and sync", "Make Q better", "Make Q X\nthen sync", "Change Q to Control", "Map Q to ⌘", "Change Q to Shift + A", "Change Q to R or S"]) {
    expect(keyRemap(text, layout, "base", null)).toBeNull();
  }
  expect(keyRemap("Make Q Print Screen", { ...layout, firmware: "kanata" }, "base", null)).toBeNull();
  expect(keyRemap("Make Q Print Screen", layout, "base", null)?.binding).toEqual(key("PRINT_SCREEN"));
});

test("only exact requests for distinct, unambiguous keys on this layer offer a local move", () => {
  expect(keyMove(" Please swap Q and W. ", layout, "base", null)).toEqual({
    kind: "key-move", copy: false, layerId: "base", from: 0, to: 1, label: "Preview swap", detail: "Q ⇄ W · Base",
  });
  expect(keyMove("exchange W with Q", layout, "base", null)).toMatchObject({ copy: false, from: 1, to: 0 });
  expect(keyMove("copy X onto R", layout, "symbols", null)).toMatchObject({ copy: true, from: 1, to: 0 });
  for (const text of ["swap q and q", "swap Q and A", "swap Q and X", "swap Q and W?", "How do I swap Q and W", "don't swap Q and W", "swap Q and W unless", "copy Q to w on symbols", "swap Q and W\nthen flash", "copy Q to W and swap A and B"]) {
    expect(keyMove(text, layout, "base", null)).toBeNull();
  }
  expect(keyMove("copy Z to empty", layout, "symbols", null)).toBeNull();
});

test("the two selected positions disambiguate only a deliberate request to swap them", () => {
  const pair = { layerId: "base", positions: [0, 3] };
  expect(keyMove("swap these keys", layout, "base", pair)).toMatchObject({ copy: false, from: 0, to: 3 });
  for (const text of ["copy these", "swap Q and W", "swap Q and A", "should I exchange these?", "swap these keys?"]) {
    expect(keyMove(text, layout, "base", pair)).toBeNull();
  }
  expect(keyMove("swap", layout, "symbols", pair)).toBeNull();
  expect(keyMove("swap", layout, "base", { ...pair, positions: [1] })).toBeNull();
  expect(keyMove("swap", layout, "base", { ...pair, positions: [1, 2, 3] })).toBeNull();
  expect(moveBetween(layout, "base", 2, 3, true)).toBeNull();
  expect(moveBetween(layout, "base", 1, 8, false)).toBeNull();
});

test("printed symbols and full names find the same key, including a key with a hold", () => {
  const keys = tinyLayout([
    key("TAB"), key("BACKSPACE"), key("ENTER"), key("CAPS_LOCK"), key("ESCAPE"), key("SLASH"),
    { kind: "holdTap", tap: { code: "SEMICOLON" }, hold: { mods: ["LSFT"] }, profileId: "home" },
    key("DOT"), key("COMMA"), key("N1"), key("F1"),
  ]);
  const request = (text: string) => keyMove(text, keys, "base", null);
  expect(request("Swap Tab and Backspace")).toMatchObject({ from: 0, to: 1, copy: false });
  expect(request("swap ⇥ and ⌫")).toEqual(request("Swap Tab and Backspace"));
  expect(request("Please copy Return onto Caps Lock.")).toMatchObject({ from: 2, to: 3, copy: true });
  expect(request("swap Caps Lock and Escape")).toMatchObject({ from: 3, to: 4 });
  expect(request("copy ; to /")).toMatchObject({ from: 6, to: 5, copy: true });
  expect(request("copy semicolon to slash")).toEqual(request("copy ; to /"));
  expect(moveAction(keys.layers[0]!.bindings[6]!, keys)).toBe("Tap Semicolon, hold Shift");
  expect(moveAction(keys.layers[0]!.bindings[5]!, keys)).toBe("Slash");
  expect(request("exchange / with .")).toMatchObject({ from: 5, to: 7 });
  expect(request("swap Comma and Period")).toMatchObject({ from: 8, to: 7 });
  expect(request("swap 1 and F1")).toMatchObject({ from: 9, to: 10 });
});

test("a long request for two named arrows opens a preview, while a question stays in chat", () => {
  const layout = tinyLayout([key("LEFT"), key("RIGHT"), key("Q"), key("W")]);
  const request = "Please swap Left Arrow and Right Arrow";
  const move = keyMove(request, layout, "base", null);
  expect(move).toMatchObject({ from: 0, to: 1, copy: false });
  expect(defaultCommandIndex(request, [move!])).toBe(0);
  expect(keyMove(request + "?", layout, "base", null)).toBeNull();
  expect(keyMove("Swap ArrowLeft and ArrowRight", layout, "base", null)).toEqual(move);
});

test("the named hand distinguishes modifiers with the same printed legend", () => {
  const layout = tinyLayout([
    { kind: "modifier", mods: ["LALT"] }, key("RIGHT_ALT"), key("ESCAPE"), key("W"),
  ]);
  for (const name of ["Option", "Alt", "⌥"]) expect(keyMove(`swap ${name} and W`, layout, "base", null)).toBeNull();
  expect(keyMove("swap Left Option and Right Option", layout, "base", null)).toMatchObject({
    from: 0, to: 1, detail: "Left Alt ⇄ Right Alt · Base",
  });
  expect(keyMove("copy Right Alt to Escape", layout, "base", null)).toMatchObject({ from: 1, to: 2, copy: true });
  expect(keyMove("swap Left Option and Right Option", { ...layout, firmware: "kanata" }, "base", null)?.detail).toBe("Left Option ⇄ Right Option · Base");
  expect(physicalKeyName("FN")).toBe("Fn");
});

test("only the active request lights the board and a preview belongs to one revision and layer", () => {
  const swap = keyMove("swap Q and W", layout, "base", null)!;
  const copy = keyMove("copy W to Q", layout, "base", null)!;
  const open = { command: swap, revision: "one" };
  expect(movePath(null, swap, "one", "base")).toBe(swap);
  expect(movePath(null, null, "one", "base")).toBeNull();
  expect(movePath(open, copy, "one", "base")).toBe(swap);
  expect(movePath(open, copy, "two", "base")).toBeNull();
  expect(movePath(open, null, "one", "symbols")).toBeNull();
  expect(movePath(open, null, "one", undefined)).toBeNull();
});

test("local names never guess between duplicate outputs or move an inherited binding", () => {
  const keys = tinyLayout([
    key("TAB"), key("TAB"), key("ENTER"), key("KP_ENTER"), key("W"),
    { kind: "key", code: "Q", mods: ["LGUI"] },
  ], [key("X"), { kind: "transparent" }, key("Y"), key("A"), key("W"), key("Z")]);
  for (const text of ["Swap Tab and W", "copy Enter to W", "swap Q and W", "swap W and ⏎?", "copy W to Tab then sync"]) {
    expect(keyMove(text, keys, "base", null)).toBeNull();
  }
  expect(keyMove("swap ⇥ and X", keys, "symbols", null)).toBeNull();
  expect(keyMove("copy X to Tab", keys, "symbols", null)).toBeNull();
});
