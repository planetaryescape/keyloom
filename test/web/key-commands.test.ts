import { expect, test } from "bun:test";
import type { Binding } from "../../src/layout/schema.ts";
import { keyMove, keyRemap, keyRequest, moveAction, moveBetween, movePath } from "../../src/web/chat/key-move.ts";
import { physicalKeyName } from "../../src/web/card/card-words.ts";
import { keySearch } from "../../src/web/chat/key-search.ts";
import { defaultCommandIndex } from "../../src/web/chat/commands.ts";
import { key, none, tinyLayout } from "../helpers/workload.ts";

const layout = tinyLayout([key("Q"), key("W"), key("A"), key("A")], [key("R"), key("X"), key("Z"), none]);

test("a request stays on this layer until the person visits another one", () => {
  const search = keySearch(layout);
  expect(search("Swap R and X", "base", null, true)).toMatchObject({
    kind: "choose-layer", layerId: "base", options: [{ layerId: "symbols", kind: "key-move", from: 0, to: 1 }],
  });
  expect(search("Swap R and X", "symbols", null, true)).toEqual(keyMove("Swap R and X", layout, "symbols", null));
  expect(search("copy R to X", "base", null, true)).toMatchObject({ kind: "choose-layer", options: [{ mode: "copy" }] });
  expect(search("Make R send Escape", "base", null, true)).toMatchObject({ kind: "choose-layer", options: [{ kind: "remap", from: 0 }] });
  expect(search("Make R Control", "base", null, true)).toMatchObject({ kind: "choose-layer", options: [{ kind: "choose-output", from: 0 }] });
  expect(search("swap A and Q", "base", null, true)?.kind).toBe("choose-key");
  expect(search("swap R and X", "base", null, false)).toBeNull();
  expect(search("swap R and X", "base", { layerId: "base", positions: [0] }, true)).toBeNull();
  expect(search("Make Q Tab", "symbols", { layerId: "symbols", positions: [0] }, true)).toBeNull();
});

test("local lookups are read only, preserve the current selection and ignore unrelated questions", () => {
  const search = keySearch(layout);
  expect(search("Where's Q?", "base", null, true)).toMatchObject({ kind: "locate", results: [{ positions: [0], label: "Press Q" }] });
  expect(search("Show me A", "base", null, true)).toMatchObject({ kind: "locate", results: [{ positions: [2] }, { positions: [3] }] });
  expect(search("Find Q", "base", { layerId: "base", positions: [0] }, true)).toBeNull();
  expect(search("Find Q", "base", null, false)).toBeNull();
  for (const text of ["Show me all keys", "Find Q on my other layout", "Find Q and save", "Where should I put Escape?", "Which key sends Ctrl+?", "Where is my keyboard?", "How do I type faster?", "Where is Q on layer 8?", "How do I press Shift twice?", "Show me Ctrl+Ctrl+C"]) {
    expect(search(text, "base", null, true)).toBeNull();
  }
});

test("lookup matches either hand of a shortcut but keeps explicit modifier sides, exact punctuation and gestures", () => {
  const doc = tinyLayout([
    { kind: "key", code: "N4", mods: ["RGUI", "LSFT"] },
    { kind: "holdTap", tap: { code: "DOT" }, hold: { mods: ["RGUI"] }, profileId: "home" },
    { kind: "modifier", mods: ["LSFT", "LGUI"] },
    { kind: "key", code: "N4", mods: ["LGUI", "RALT", "LSFT"] },
  ]);
  const search = (text: string) => keySearch(doc)(text, "base", null, true);
  expect(search("Where is ⌘⇧4?")).toMatchObject({ results: [{ positions: [0] }] });
  expect(search("Where is Command+Shift?")).toMatchObject({ results: [{ positions: [2] }] });
  expect(search("Find Right Command")).toMatchObject({ results: [{ positions: [1], label: "Hold ." }] });
  expect(search("Find Left Command")).toMatchObject({ results: [] });
  expect(search("Which key sends .?")).toMatchObject({ results: [{ positions: [1], label: "Tap ." }] });
});

test("an absent output can go on an unused key or a plain tap without disturbing other actions", () => {
  const held: Binding = { kind: "holdTap", tap: { code: "A" }, hold: { mods: ["LCTL"] }, profileId: "home" };
  const doc = tinyLayout([held, { kind: "key", code: "B", mods: ["LSFT"] }, none, { kind: "transparent" }]);
  const search = (text: string) => {
    const lookup = keySearch(doc)(text, "base", null, true);
    if (lookup?.kind !== "locate") throw new Error(text);
    return lookup.placement;
  };
  const absent = search("Where is Delete?");
  expect(absent?.positions).toEqual([2, 0]);
  expect(absent?.choose(0)).toMatchObject({ kind: "remap", from: 0, binding: { ...held, tap: { code: "DELETE" } } });
  expect(absent?.choose(2)).toMatchObject({ from: 2, binding: key("DELETE") });
  for (const i of [-1, 1, 3, 4]) expect(absent?.choose(i)).toBeNull();
  expect(search("Find Cmd+Shift+4")?.positions).toEqual([2]);
  expect(search("Find Cmd+Shift+4")?.choose(2)).toMatchObject({ binding: { kind: "key", code: "N4", mods: ["LSFT", "LGUI"] } });
  for (const text of ["Where is A?", "Where is Shift?", "Find Return", "Find Command+Option"]) expect(search(text)).toBeNull();
  expect(doc.layers[0]?.bindings[0]).toEqual(held);
  doc.firmware = "kanata";
  expect(search("Find KC_RETN")).toBeNull();
});

test("a combo lists all the layers it works on, opening on the current layer when possible", () => {
  const doc = tinyLayout([key("F"), key("D"), key("Y"), none], [key("I"), key("L"), none, none]);
  const combo = { id: "chord", name: "Tab", positions: [0, 1], output: key("TAB") };
  doc.combos.push({ ...combo, layerIds: "all" });
  const lookup = () => keySearch(doc)("Find Tab", "symbols", null, true);
  expect(lookup()).toMatchObject({
    question: "Tab on 2 layers", results: [{ layerId: "symbols", comboId: "chord", label: "Press I + L together", scope: "All layers" }],
  });
  doc.combos[0] = { ...combo, layerIds: ["base"] };
  expect(lookup()).toMatchObject({
    question: "Tab on Base", results: [{ layerId: "base", scope: "Base", label: "Press F + D together" }],
  });
});

test("a path from the base layer cannot rely on holding its destination switch", () => {
  const held: Binding = { kind: "layer", action: "momentary", layerId: "symbols" };
  const keys = tinyLayout([held, key("H"), key("Y"), key("N")], [key("UP"), key("LEFT"), none, none]);
  const search = keySearch(keys);
  const up = search("Find Up Arrow", "base", null, true);
  expect(up?.kind).toBe("locate");
  if (up?.kind !== "locate") return;
  expect(up.results[0]?.via).toBeUndefined();
  expect(search("Find Left Arrow", "base", null, true)).toMatchObject({ results: [{ layerId: "symbols", via: { position: 0, action: "Hold", target: "H" } }] });
});

test("layers that inherit either key, repeat an action or have no usable choice cannot take the edit", () => {
  const keys = tinyLayout([key("Q"), key("W"), key("A"), key("B")], [key("R"), { kind: "transparent" }, none, none]);
  const shift: Binding = { kind: "holdTap", tap: { code: "R" }, hold: { mods: ["LSFT"] }, profileId: "home" };
  keys.layers.push({ id: "shift", name: "Shift", bindings: [shift, shift, none, none] });
  const search = keySearch(keys);
  expect(search("Swap R and W", "base", null, true)?.kind).toBe("no-match");
  expect(search("Make R Right Option", "base", null, true)).toMatchObject({ kind: "choose-layer", options: [{ layerId: "symbols" }] });
  expect(search("Change R to Escape", "base", null, true)).toMatchObject({ kind: "choose-layer", options: [
    { layerId: "symbols", kind: "remap" }, { layerId: "shift", kind: "choose-key" },
  ] });
  expect(search("Where is X?", "base", null, true)).toMatchObject({ kind: "locate", results: [] });
  for (const text of ["Swap R and W?", "Do not copy R to W", "Copy R to W then sync", "Make R better", "Make R R", "Change R to Escape and save", "Swap R and R", "Where is X in my other config?"]) {
    expect(search(text, "base", null, true)).toBeNull();
  }
});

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
  for (const phrase of ["Make Q .", "Make Q send .", "Make Q act as .", "Make Q .."]) {
    expect(request(phrase)).toEqual(request("map Q to ."));
  }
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
  expect(keyRemap("Make it Escape", keys, "base", { layerId: "base", positions: [6] })).toMatchObject({ from: 6, binding: key("ESCAPE") });
  for (const i of [2, 3, 4, 5, 7]) {
    expect(keyRemap("Make it Escape", keys, "base", { layerId: "base", positions: [i] })).toBeNull();
  }
});

test("only the selected key can answer 'this key' and a name cannot override selection", () => {
  const selected = { layerId: "base", positions: [3] };
  const edit = keyRemap("Make this key Escape", layout, "base", selected);
  expect(edit).toMatchObject({ from: 3, binding: key("ESCAPE") });
  expect(keyRemap("change it to Escape", layout, "base", selected)).toEqual(edit);
  expect(keyRemap("change A to Escape", layout, "base", selected)).toEqual(edit);
  expect(keyRemap("make this key Escape", layout, "base", null)).toBeNull();
  expect(keyRemap("change Q to Escape", layout, "base", selected)).toBeNull();
  expect(keyRemap("change this to Escape", layout, "symbols", selected)).toBeNull();
  expect(keyRemap("change it to Escape", layout, "base", { ...selected, positions: [1, 2] })).toBeNull();
});

test("an unsided modifier asks for a hand, even when the source also needs a choice", () => {
  for (const [text, left, right] of [["Control", "LCTL", "RCTL"], ["Ctrl", "LCTL", "RCTL"], ["Cmd", "LGUI", "RGUI"], ["⇧", "LSFT", "RSFT"], ["Option", "LALT", "RALT"]] as const) {
    const result = keyRequest(`Change Q to ${text}`, layout, "base", null);
    if (result?.kind !== "choose-output") throw new Error(text);
    expect(result.options.map((option) => option.edit?.binding)).toEqual([{ kind: "modifier", mods: [left] }, { kind: "modifier", mods: [right] }]);
  }
  const choice = keyRequest("Make A Control", layout, "base", null);
  if (choice?.kind !== "choose-key") throw new Error("Expected both A keys");
  const side = choice.choose(3);
  if (side?.kind !== "choose-output") throw new Error("Expected both Control keys");
  expect(side.options[1]?.edit).toEqual(keyRemap("Change it to Right Control", layout, "base", { layerId: "base", positions: [3] }));
  const held = tinyLayout([{ kind: "holdTap", tap: { code: "Q" }, hold: { mods: ["RALT"] }, profileId: "home" }]);
  expect(keyRequest("Change Q to Control", held, "base", null)).toBeNull();
});

test("a shortcut in words or symbols opens a single draft on the named key", () => {
  for (const [text, code, mods] of [
    ["Make Q send Cmd+Shift+4", "N4", ["LSFT", "LGUI"]],
    ["Map Q to Ctrl+C", "C", ["LCTL"]],
    ["Make Q ⌘K", "K", ["LGUI"]],
    ["Change Q to Shift + A", "A", ["LSFT"]],
    ["Make Q send Command Space", "SPACE", ["LGUI"]],
    ["Set Q to Ctrl+Alt+Delete", "DELETE", ["LCTL", "LALT"]],
    ["Remap Q to ⌥⇧P", "P", ["LSFT", "LALT"]],
    ["Make Q send ⌘⇧4", "N4", ["LSFT", "LGUI"]],
    ["Map Q to Control + Shift + Tab", "TAB", ["LCTL", "LSFT"]],
    ["Make Q Ctrl+Left Arrow", "LEFT", ["LCTL"]],
    ["Map Q to Cmd+/", "SLASH", ["LGUI"]],
    ["Set Q to Win+D", "D", ["LGUI"]],
    ["Make Q Ctrl+.", "DOT", ["LCTL"]],
    ["Change Q to ⌘.", "DOT", ["LGUI"]],
    ["Change Q to Ctrl+Q.", "Q", ["LCTL"]],
  ] as const) {
    const edit = keyRemap(text, layout, "base", null);
    expect(edit).toMatchObject({ kind: "remap", from: 0, layerId: "base", binding: { kind: "key", code, mods } });
    expect(defaultCommandIndex(text, [edit!])).toBe(0);
  }
  expect(keyRemap("Make this key ⌘C", layout, "base", { layerId: "base", positions: [1] })).toMatchObject({ from: 1, binding: { kind: "key", code: "C", mods: ["LGUI"] } });
  expect(keySearch(layout)("Make R send Ctrl+S", "base", null, true)).toMatchObject({ kind: "choose-layer", options: [{ layerId: "symbols", kind: "remap", from: 0 }] });
  expect(keyRequest("Set A to Ctrl+S", layout, "base", null)).toMatchObject({ kind: "choose-key", positions: [2, 3] });
  expect(layout.layers[0]?.bindings[0]).toEqual(key("Q"));
});

test("a shortcut never discards a hold, an existing shortcut or a firmware constraint", () => {
  const hold: Binding = { kind: "holdTap", tap: { code: "S" }, hold: { layerId: "symbols" }, profileId: "thumb" };
  const board = tinyLayout([hold, { kind: "key", code: "Q", mods: ["RCTL"] }]);
  expect(keyRemap("Make S send Cmd+S", board, "base", null)).toBeNull();
  for (const firmware of ["zmk", "kanata"] as const) {
    const keys = { ...board, firmware };
    expect(keyRemap("Make S send Cmd+S", keys, "base", null)?.binding).toEqual({ ...hold, tap: { code: "S", mods: ["LGUI"] } });
    expect(keyRemap("Make this key ⌘C", keys, "base", { layerId: "base", positions: [1] })).toBeNull();
  }
  expect(keyRemap("Make Q send Cmd+Print Screen", { ...layout, firmware: "kanata" }, "base", null)).toBeNull();
});

test("a sided modifier in a request never turns an arrow into a shortcut by mistake", () => {
  const arrow = tinyLayout([key("LEFT")]);
  const both = tinyLayout([key("LEFT"), key("LEFT_SHIFT")]);
  expect(keyRequest("Make Left Shift A", arrow, "base", null)).toBeNull();
  expect(keyRequest("Make Left Shift + A", both, "base", null)).toBeNull();
  expect(keyRequest("Make Left Shift A", both, "base", null)).toMatchObject({ from: 1, binding: key("A") });
  expect(keyRequest("Make Left send Shift + A", both, "base", null)).toMatchObject({ from: 0, binding: { code: "A", mods: ["LSFT"] } });
});

test("questions, ambiguous keys, compound requests and unsupported outputs stay out of the editor", () => {
  for (const text of [
    "Change A to B", "Change Q to Q", "Change Q to W?", "Can you make Q Escape?", "Do not change Q to R",
    "Set Q to W and sync", "Make Q better", "Make Q X\nthen sync", "Change Q to Control", "Map Q to ⌘", "Change Q to R or S",
    "Make Q send Cmd+Shift+4 and sync", "Make Q send Cmd+C or Cmd+V", "What if I map Q to Ctrl+W?", "Map Q to Ctrl+",
    "Map Q to Command+Control+Shift", "Make W send Cmd V wait 0", "Make W send Cmd V wait 20", "Make Q send Ctrl + C twice",
    "Make Q send Ctrl+C then Ctrl+V", "Map Q to Cmd Cmd C", "Map Q to Shift+⇧X", "Map Q to Ctrl++", "Make Q send ⌘⌘C",
    "Map Q to Cmd+Left Shift", "Change W to Meta+Control+", "Make W send Cmd+K?",
  ]) {
    expect(keyRemap(text, layout, "base", null)).toBeNull();
  }
  expect(keyRemap("Make Q Print Screen", { ...layout, firmware: "kanata" }, "base", null)).toBeNull();
  expect(keyRemap("Make Q Print Screen", layout, "base", null)?.binding).toEqual(key("PRINT_SCREEN"));
});

test("Ask keeps taps separate from whole keys for named and selected swaps", () => {
  const keys = tinyLayout([
    { kind: "holdTap", tap: { code: "D" }, hold: { mods: ["LGUI"] }, profileId: "home" },
    key("P"), key("R"), key("R"),
  ]);
  const search = keySearch(keys);
  const taps = { kind: "key-move", from: 0, to: 1, mode: "swapTaps", label: "Preview tap swap", detail: "D ⇄ P · Holds stay in place" };
  for (const phrase of ["Swap taps on D and P", "swap taps D and P", "please exchange just the taps of D with P.", "swap what D and P type"]) {
    expect(search(phrase, "base", null, true)).toMatchObject(taps);
  }
  for (const phrase of ["swap taps", "Swap just the taps", "exchange their taps"]) {
    expect(search(phrase, "base", { layerId: "base", positions: [0, 1] }, true)).toMatchObject(taps);
  }
  expect(keyMove("swap D with P", keys, "base", null)?.mode).toBe("swapBindings");
  const choice = search("swap taps on D and R", "base", null, true);
  if (choice?.kind !== "choose-key") throw new Error("Expected both copies of R");
  expect(choice.positions).toEqual([2, 3]);
  expect(choice.choose(3)).toMatchObject({ ...taps, to: 3, detail: "D ⇄ R · Holds stay in place" });
  expect(choice.choose(1)).toBeNull();
  expect(keyMove("swap taps D and P?", keys, "base", null)).toBeNull();
  expect(keyMove("don't swap taps D and P", keys, "base", null)).toBeNull();
  expect(keyMove("swap taps", keys, "base", { layerId: "base", positions: [2, 3] })).toBeNull();
});

test("a request to swap taps cannot turn into a whole swap on an unsupported key or another layer", () => {
  const keys = tinyLayout([key("D"), key("LEFT_CTRL"), key("S"), none], [key("R"), key("X"), key("Z"), none]);
  const search = keySearch(keys);
  expect(search("swap taps D and Left Control", "base", null, true)?.kind).toBe("no-match");
  expect(search("swap taps on R and X", "base", null, true)).toMatchObject({
    kind: "choose-layer", options: [{ kind: "key-move", layerId: "symbols", mode: "swapTaps" }],
  });
  expect(keyMove("swap taps", keys, "base", { layerId: "base", positions: [0, 1] })).toBeNull();
});

test("only exact requests for distinct, unambiguous keys on this layer offer a local move", () => {
  expect(keyMove(" Please swap Q and W. ", layout, "base", null)).toEqual({
    kind: "key-move", mode: "swapBindings", layerId: "base", from: 0, to: 1, label: "Preview swap", detail: "Q ⇄ W · Base",
  });
  expect(keyMove("exchange W with Q", layout, "base", null)).toMatchObject({ mode: "swapBindings", from: 1, to: 0 });
  expect(keyMove("copy X onto R", layout, "symbols", null)).toMatchObject({ mode: "copy", from: 1, to: 0 });
  for (const text of ["swap q and q", "swap Q and A", "swap Q and X", "swap Q and W?", "How do I swap Q and W", "don't swap Q and W", "swap Q and W unless", "copy Q to w on symbols", "swap Q and W\nthen flash", "copy Q to W and swap A and B"]) {
    expect(keyMove(text, layout, "base", null)).toBeNull();
  }
  expect(keyMove("copy Z to empty", layout, "symbols", null)).toBeNull();
});

test("the two selected positions disambiguate only a deliberate request to swap them", () => {
  const pair = { layerId: "base", positions: [0, 3] };
  expect(keyMove("swap these keys", layout, "base", pair)).toMatchObject({ mode: "swapBindings", from: 0, to: 3 });
  for (const text of ["copy these", "swap Q and W", "swap Q and A", "should I exchange these?", "swap these keys?"]) {
    expect(keyMove(text, layout, "base", pair)).toBeNull();
  }
  expect(keyMove("swap", layout, "symbols", pair)).toBeNull();
  expect(keyMove("swap", layout, "base", { ...pair, positions: [1] })).toBeNull();
  expect(keyMove("swap", layout, "base", { ...pair, positions: [1, 2, 3] })).toBeNull();
  expect(moveBetween(layout, "base", 2, 3, true)).toBeNull();
  expect(moveBetween(layout, "base", 1, 8, false)).toBeNull();
});

test("a request to copy two selected keys asks for direction before showing a preview", () => {
  const pair = { layerId: "base", positions: [0, 3] };
  for (const text of ["Copy", "copy these keys", "Please copy the selected keys."]) {
    const result = keyRequest(text, layout, "base", pair);
    if (result?.kind !== "choose-key") throw new Error(text);
    expect(result.positions).toEqual([0, 3]);
    expect(result.choose(3)).toMatchObject({ kind: "key-move", mode: "copy", from: 3, to: 0 });
    expect(result.choose(0)).toMatchObject({ kind: "key-move", mode: "copy", from: 0, to: 3 });
    expect(result.choose(1)).toBeNull();
  }
  for (const text of ["Copy?", "Please copy Q to A", "copy these keys then save"]) expect(keyRequest(text, layout, "base", pair)).toBeNull();
  expect(keyRequest("copy", layout, "symbols", pair)).toBeNull();
});

test("Ask never leads to a choice with every key disabled", () => {
  const repeated = tinyLayout([key("TAB"), key("TAB"), key("RIGHT_SHIFT"), key("LEFT_SHIFT")]);
  const input = keySearch(repeated);
  for (const text of ["Make Tab Tab", "Swap Tab and Tab", "Copy Tab to Tab", "Change Tab to ⇥", "Copy ⇥ onto Tab"]) {
    expect(input(text, "base", null, true)).toBeNull();
  }
  const partial = input("Copy Shift to Right Shift", "base", null, true);
  if (partial?.kind !== "choose-key") throw new Error("Expected both Shift keys");
  expect(partial.choose(2)).toBeNull();
  expect(partial.choose(3)).toMatchObject({ from: 3, to: 2 });
});

test("Ask resolves each repeated name independently, including keys with the same printed symbol", () => {
  const keys = tinyLayout([key("TAB"), key("TAB"), key("ESCAPE"), key("ESCAPE")]);
  for (const [text, copy] of [["Copy Tab to Esc", true], ["swap ⇥ and Escape", false]] as const) {
    const tabs = keyRequest(text, keys, "base", null);
    if (tabs?.kind !== "choose-key") throw new Error(text);
    expect(tabs.positions).toEqual([0, 1]);
    expect(tabs.choose(2)).toBeNull();
    for (const from of tabs.positions) {
      const escapes = tabs.choose(from);
      if (escapes?.kind !== "choose-key") throw new Error(text);
      expect(escapes.positions).toEqual([2, 3]);
      for (const to of escapes.positions) expect(escapes.choose(to)).toEqual(moveBetween(keys, "base", from, to, copy));
    }
  }
  for (const text of ["Swap Tab and Q", "Swap Tab and Esc?", "Copy Tab to Esc then save"]) expect(keyRequest(text, keys, "base", null)).toBeNull();
});

test("a repeated tap name never changes a hold or selects an inherited action", () => {
  const held: Binding = { kind: "holdTap", tap: { code: "ESCAPE" }, hold: { mods: ["LCTL"] }, profileId: "thumb" };
  const keys = tinyLayout([key("ESCAPE"), held, key("R")], [key("ESCAPE"), { kind: "transparent" }, key("R")]);
  for (const text of ["Make Escape send Q", "Remap Esc to Q"]) {
    const choice = keyRequest(text, keys, "base", null);
    if (choice?.kind !== "choose-key") throw new Error(text);
    expect(choice.positions).toEqual([0, 1]);
    expect(choice.choose(0)).toMatchObject({ kind: "remap", from: 0, binding: key("Q") });
    expect(choice.choose(1)).toMatchObject({ kind: "remap", from: 1, binding: { ...held, tap: { code: "Q" } } });
    expect(keyRequest(text, keys, "symbols", null)).toBeNull();
    expect(keyRequest(text, keys, "base", { layerId: "base", positions: [2] })).toBeNull();
  }
  expect(keyRequest("copy R to Escape", keys, "symbols", null)).toBeNull();
  expect(keyRequest("Change Esc to a random key", keys, "base", null)).toBeNull();
});

test("printed symbols and full names find the same key, including a key with a hold", () => {
  const keys = tinyLayout([
    key("TAB"), key("BACKSPACE"), key("ENTER"), key("CAPS_LOCK"), key("ESCAPE"), key("SLASH"),
    { kind: "holdTap", tap: { code: "SEMICOLON" }, hold: { mods: ["LSFT"] }, profileId: "home" },
    key("DOT"), key("COMMA"), key("N1"), key("F1"),
  ]);
  const request = (text: string) => keyMove(text, keys, "base", null);
  expect(request("Swap Tab and Backspace")).toMatchObject({ from: 0, to: 1, mode: "swapBindings" });
  expect(request("swap ⇥ and ⌫")).toEqual(request("Swap Tab and Backspace"));
  expect(request("Please copy Return onto Caps Lock.")).toMatchObject({ from: 2, to: 3, mode: "copy" });
  expect(request("swap Caps Lock and Escape")).toMatchObject({ from: 3, to: 4 });
  expect(request("copy ; to /")).toMatchObject({ from: 6, to: 5, mode: "copy" });
  expect(request("copy semicolon to slash")).toEqual(request("copy ; to /"));
  expect(moveAction(keys.layers[0]!.bindings[6]!, keys)).toBe("Tap Semicolon, hold Left Shift");
  expect(moveAction(keys.layers[0]!.bindings[5]!, keys)).toBe("Slash");
  expect(request("exchange / with .")).toMatchObject({ from: 5, to: 7 });
  expect(request("swap Comma and Period")).toMatchObject({ from: 8, to: 7 });
  expect(request("swap 1 and F1")).toMatchObject({ from: 9, to: 10 });
});

test("a long request for two named arrows opens a preview, while a question stays in chat", () => {
  const layout = tinyLayout([key("LEFT"), key("RIGHT"), key("Q"), key("W")]);
  const request = "Please swap Left Arrow and Right Arrow";
  const move = keyMove(request, layout, "base", null);
  expect(move).toMatchObject({ from: 0, to: 1, mode: "swapBindings" });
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
    from: 0, to: 1, detail: "Left Option ⇄ Right Option · Base",
  });
  expect(keyMove("copy Right Alt to Escape", layout, "base", null)).toMatchObject({ from: 1, to: 2, mode: "copy" });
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
