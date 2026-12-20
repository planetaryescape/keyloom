import { expect, test } from "bun:test";
import { keyExamples } from "../../src/web/chat/key-examples.ts";
import { keySearch } from "../../src/web/chat/key-search.ts";
import { locateRequest } from "../../src/web/chat/locate.ts";
import { demonstration } from "../../src/web/chat/ShortcutDemo.tsx";
import { pressTiming } from "../../src/web/keyboard/demonstration.ts";
import { key, none, tinyLayout } from "../helpers/workload.ts";

test("the guide waits out the hold before the tap and lets the tap come back up first", () => {
  for (const ms of [0, 200, 750, 1800]) {
    const { first, second, result } = pressTiming("hold", ms);
    expect(second.delay).toBeGreaterThan(first.delay + 76 + ms);
    expect(result).toBeGreaterThan(second.delay);
    expect(first.delay + first.duration - 120).toBeGreaterThan(second.delay + second.duration);
  }
});

test("the second tap in a roll overlaps the first before the letters appear", () => {
  const { first, second, result } = pressTiming("roll");
  expect(second.delay).toBeGreaterThan(first.delay);
  expect(second.delay + 76).toBeLessThan(first.delay + first.duration - 120);
  expect(result).toBeGreaterThan(second.delay + 76);
});

test("every example resolves on the visible layer without a second choice", () => {
  const doc = tinyLayout([key("Q"), key("W"), key("A"), key("A")], [none, none, none, none]);
  const search = keySearch(doc);
  const examples = keyExamples(doc, "base", search, true);
  expect(examples.map((item) => item.text)).toEqual(["Swap Q and W", "Make Q send ⌘K"]);
  for (const { text, action } of examples) {
    if (action.kind === "find") throw new Error("Unexpected lookup");
    expect(search(text, "base", null, true)).toEqual(action);
  }
  expect(keyExamples(doc, "symbols", search, true)).toEqual([]);
});

test("a held layer overlaps the press, a toggle ends first", () => {
  for (const action of ["momentary", "toggle", "oneShot"] as const) {
    const doc = tinyLayout([{ kind: "layer", action, layerId: "symbols" }, key("H"), key("Y"), key("N")], [key("UP"), key("LEFT"), none, none]);
    const examples = keyExamples(doc, "base", keySearch(doc), true);
    expect(examples[0]?.action).toMatchObject({ kind: "find", positions: [0, 1] });
    expect(keyExamples(doc, "base", keySearch(doc), false).some((sample) => sample.action.kind === "find")).toBe(false);
    const show = (text: string) => demonstration(doc, "base", locateRequest(text, doc, "base")?.results[0]);
    const demo = show("Where is Left Arrow?");
    expect(demo).toEqual({ first: 0, second: 1, action: action === "momentary" ? "hold" : action === "toggle" ? "toggle" : "tap" });
    if (!demo) continue;
    const { first, second, result } = pressTiming(demo.action);
    expect(first.delay).toBeLessThan(second.delay);
    expect(first.delay + first.duration > second.delay + second.duration).toBe(action === "momentary");
    if (action !== "momentary") expect(first.delay + first.duration).toBeLessThan(second.delay);
    expect(result).toBeGreaterThan(second.delay);
    expect(show("Find Up Arrow")).toBeNull();
  }
});

test("only a matching pair on this layer plays both presses at once", () => {
  const doc = tinyLayout([key("Q"), key("W"), key("E"), key("R")], [key("N"), key("M"), none, none]);
  const combo = { id: "tab", name: "Tab", layerIds: ["symbols"], positions: [0, 1], output: key("TAB") };
  doc.combos.push(combo);
  const show = (layer: string) => demonstration(doc, layer, locateRequest("Where is Tab?", doc, layer)?.results[0]);
  expect(show("base")).toBeNull();
  expect(show("symbols")).toEqual({ first: 0, second: 1, action: "together" });
  const { first, second } = pressTiming("together");
  expect(first).toEqual(second);
  combo.positions.push(2);
  expect(show("symbols")).toBeNull();
});
