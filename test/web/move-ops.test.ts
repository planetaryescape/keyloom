import { describe, expect, test } from "bun:test";
import { applyOps } from "../../src/layout/apply-ops.ts";
import { savedKeys, swapPartner } from "../../src/web/editor/saved-slots.ts";
import {
  copyOps, copySummary, matchingSwap, pasteOps, pasteSummary, quickAssignOps, quickAssignSummary, sameSlot, swapForCopy, swapOps, swapSummary,
} from "../../src/web/editor/move-ops.ts";
import { validate } from "../../src/validation/validate.ts";
import { key, tiny, tinyBoard } from "../helpers/tiny.ts";

const at = (layerId: string, position: number) => ({ layerId, position });

describe("swapping", () => {
  test("only one destination and the original copied binding qualify for an exchange", () => {
    const source = at("num", 0);
    const dest = at("base", 0);
    const ops = pasteOps(tiny(), key("N1"), [dest])!;
    expect(swapForCopy(tiny(), source, ops)).toEqual({ op: "swapBindings", a: source, b: dest });
    expect(swapForCopy(tiny(), at("num", 1), ops)).toBeNull();
    expect(swapForCopy(tiny(), at("gone", 0), ops)).toBeNull();
    expect(swapForCopy(tiny(), source, pasteOps(tiny(), key("N1"), [dest, at("base", 1)])!)).toBeNull();
    expect(swapForCopy(tiny(), source, [{ op: "setBinding", at: dest, binding: { kind: "key", code: "N1", mods: ["LCTL"] } }])).toBeNull();
  });

  test("the saved swap follows both positions across layers regardless of the order in the diff", () => {
    const a = at("base", 0);
    const b = at("num", 3);
    const ops = swapOps(tiny(), a, b)!;
    const swap = savedKeys(tiny(), [b, a], ops);
    if (swap?.op !== "swapBindings") throw new Error("Expected a saved swap");
    expect(swapPartner(swap, a)).toEqual(b);
    expect(swapPartner(swap, b)).toEqual(a);
    expect(swapPartner(swap, at("num", 0))).toBeNull();
    expect(savedKeys(tiny(), [b, a])).toBeUndefined();
    expect(savedKeys(tiny(), [b, at("base", 1)], ops)).toBeUndefined();
    expect(savedKeys(tiny(), [b, a], [...ops, ...ops])).toBeUndefined();
    expect(savedKeys(tiny(), [b], copyOps(tiny(), a, b)!)).toEqual({ op: "setBinding", at: b, before: key("N4") });
  });

  test("two keys on different layers are one swapBindings op, and it swaps both", () => {
    const ops = swapOps(tiny(), at("base", 0), at("num", 3));
    expect(ops).toEqual([{ op: "swapBindings", a: at("base", 0), b: at("num", 3) }]);
    const out = applyOps(tiny(), ops ?? []);
    expect(out.ok && out.layout.layers[0]?.bindings[0]).toEqual(key("N4"));
    expect(out.ok && out.layout.layers[1]?.bindings[3]).toEqual(key("A"));
    expect(validate(tinyBoard, tiny(), ops ?? []).diff.changed).toEqual([at("base", 0), at("num", 3)]);
  });

  test("a direct remap to one other letter offers the same reversible exchange as a drag", () => {
    const edit = { op: "setBinding", at: at("base", 0), binding: key("B") } as const;
    const match = matchingSwap(tiny(), [edit]);
    expect(match?.ops).toEqual([{ op: "swapBindings", a: at("base", 0), b: at("base", 1) }]);
    expect(match?.summary).toBe("Swapped A on Base and B on Base");
    expect(validate(tinyBoard, tiny(), match?.ops ?? []).ok).toBe(true);
    expect(matchingSwap(tiny(), [edit, { ...edit, at: at("base", 3) }])).toBeNull();
    expect(matchingSwap(tiny(), [{ ...edit, binding: key("A") }])).toBeNull();
    expect(matchingSwap(tiny(), [{ ...edit, binding: key("Z") }])).toBeNull();
    expect(matchingSwap(tiny(), [{ ...edit, binding: { kind: "key", code: "B", mods: ["LCTL"] } }])).toBeNull();
    expect(matchingSwap(tiny(), [{ ...edit, at: at("base", 2) }])).toBeNull();
  });

  test("a direct edit offers a swap for a single matching symbol, number or control", () => {
    for (const [source, target, first, second] of [
      ["TAB", "BACKSPACE", "Tab", "Backspace"],
      ["N1", "N2", "1", "2"],
      ["SEMICOLON", "SLASH", "Semicolon", "Slash"],
      ["LEFT_GUI", "RIGHT_ALT", "Left Command", "Right Option"],
      ["LEFT_ALT", "RIGHT_GUI", "Left Option", "Right Command"],
    ] as const) {
      const layout = tiny();
      layout.layers[0]!.bindings[0] = key(source);
      layout.layers[0]!.bindings[1] = key(target);
      const match = matchingSwap(layout, [{ op: "setBinding", at: at("base", 0), binding: key(target) }]);
      expect(match).toMatchObject({ fromLabel: first, toLabel: second, to: at("base", 1) });
      expect(match?.ops).toEqual([{ op: "swapBindings", a: at("base", 0), b: at("base", 1) }]);
    }
  });

  test("a single modifier swaps by side and keeps its original binding", () => {
    const layout = tiny();
    const keys = layout.layers[0]!.bindings;
    keys[1] = { kind: "modifier", mods: ["RALT"] };
    keys[3] = key("LEFT_ALT");
    const edit = { op: "setBinding", at: at("base", 0), binding: key("RIGHT_ALT") } as const;
    const match = matchingSwap(layout, [edit]);
    expect(match).toMatchObject({ to: at("base", 1), fromLabel: "A", toLabel: "Right Option" });
    const result = applyOps(layout, match?.ops ?? []);
    expect(result.ok && result.layout.layers[0]?.bindings).toEqual([{ kind: "modifier", mods: ["RALT"] }, key("A"), ...keys.slice(2)]);
    expect(matchingSwap(layout, [{ op: "setBinding", at: at("base", 1), binding: { kind: "modifier", mods: ["LALT"] } }]))
      .toMatchObject({ to: at("base", 3), fromLabel: "Right Option", toLabel: "Left Option" });
    keys[3] = key("RIGHT_ALT");
    expect(matchingSwap(layout, [edit])).toBeNull();
    keys[1] = { kind: "modifier", mods: ["LCTL", "RALT"] };
    expect(matchingSwap(layout, [{ ...edit, at: at("base", 1) }])).toBeNull();
  });

  test("a selected Escape can swap with Backspace even when another key also taps Escape", () => {
    const layout = tiny();
    const keys = layout.layers[0]!.bindings;
    keys[0] = key("ESCAPE");
    keys[1] = key("BACKSPACE");
    keys[3] = { kind: "holdTap", tap: { code: "ESCAPE" }, hold: { mods: ["LCTL"] }, profileId: "home" };
    const change = { op: "setBinding", at: at("base", 0), binding: key("BACKSPACE") } as const;
    const match = matchingSwap(layout, [change]);
    const out = applyOps(layout, match?.ops ?? []);
    expect(out.ok && out.layout.layers[0]?.bindings).toEqual([key("BACKSPACE"), key("ESCAPE"), ...keys.slice(2)]);
    expect(matchingSwap(layout, [{ ...change, at: at("base", 3) }])).toBeNull();
    expect(matchingSwap(layout, [{ ...change, at: at("base", 1), binding: key("ESCAPE") }])).toBeNull();
  });

  test("a tap swap leaves the destination hold at its original position", () => {
    const edit = { op: "setBinding", at: at("base", 0), binding: key("B") } as const;
    const layout = tiny();
    const keys = layout.layers[0]!.bindings;
    keys[1] = { kind: "holdTap", tap: { code: "B" }, hold: { mods: ["LSFT"] }, profileId: "p" };
    const swapped = matchingSwap(layout, [edit]);
    const partner = { ...keys[1], tap: { code: "A" } };
    const op = { op: "swapTaps", a: edit.at, b: at("base", 1) } as const;
    expect(swapped).toMatchObject({ tapsOnly: true, fromLabel: "A", toLabel: "B", ops: [op], second: partner });
    const result = applyOps(layout, swapped!.ops);
    expect(result.ok && result.layout.layers[0]?.bindings).toEqual([key("B"), partner, ...keys.slice(2)]);
    const checked = validate(tinyBoard, layout, swapped!.ops);
    expect(checked.ok).toBe(true);
    expect(checked.diff.changed).toEqual([op.a, op.b]);
    const saved = savedKeys(layout, checked.diff.changed, swapped!.ops);
    expect(saved).toEqual(op);
    if (saved?.op !== "swapTaps") throw new Error("Expected a saved tap swap");
    expect(swapPartner(saved, op.b)).toEqual(op.a);
    expect(swapPartner(saved, op.a)).toEqual(op.b);
    expect(matchingSwap(layout, [{ ...edit, binding: { ...keys[1] } }])).toBeNull();
  });

  test("a tap swap offers exactly the draft and never discards a hold, a timing edit or a shortcut", () => {
    const layout = tiny();
    const keys = layout.layers[0]!.bindings;
    keys[0] = { kind: "holdTap", tap: { code: "A" }, hold: { mods: ["LGUI"] }, profileId: "p" };
    const binding = { ...keys[0], tap: { code: "B" } };
    const edit = { op: "setBinding", at: at("base", 0), binding } as const;
    expect(matchingSwap(layout, [edit])).toMatchObject({ tapsOnly: true, second: key("A") });
    keys[1] = { kind: "holdTap", tap: { code: "B" }, hold: { layerId: "nav" }, profileId: "p" };
    const offer = matchingSwap(layout, [edit]);
    expect(offer).toMatchObject({ tapsOnly: true, first: binding, second: { ...keys[1], tap: { code: "A" } } });
    expect(offer?.summary).toBe("Swapped A and B taps on Base, keeping holds in place");
    expect(matchingSwap(layout, [{ ...edit, binding: key("B") }])).toBeNull();
    expect(matchingSwap(layout, [{ ...edit, binding: { ...binding, profileId: "other" } }])).toBeNull();
    expect(matchingSwap(layout, [{ ...edit, binding: { ...binding, hold: { mods: ["RGUI"] } } }])).toBeNull();
    expect(matchingSwap(layout, [{ ...edit, binding: { ...binding, tap: { code: "B", mods: ["LALT"] } } }])).toBeNull();
    keys[1] = key("LEFT_GUI");
    expect(matchingSwap(layout, [{ ...edit, binding: { ...binding, tap: { code: "LEFT_GUI" } } }])).toBeNull();
    keys[1] = { kind: "key", code: "B", mods: ["LALT"] };
    expect(matchingSwap(layout, [edit])).toBeNull();
  });

  test("a tap swap cannot choose between duplicate destinations", () => {
    const edit = { op: "setBinding", at: at("base", 0), binding: key("B") } as const;
    const layout = tiny();
    layout.layers[0]!.bindings[3] = { kind: "holdTap", tap: { code: "B" }, hold: { mods: ["LSFT"] }, profileId: "p" };
    expect(matchingSwap(layout, [edit])).toBeNull();
    layout.layers[0]!.bindings[3] = key("B");
    expect(matchingSwap(layout, [edit])).toBeNull();
  });

  test("a key swapped with itself is nothing", () => {
    expect(swapOps(tiny(), at("base", 1), at("base", 1))).toBeNull();
    expect(sameSlot(at("base", 1), at("base", 1))).toBe(true);
  });

  test("moving identical or missing bindings never submits a change", () => {
    const layout = tiny();
    layout.layers[1]!.bindings[3] = key("A");
    for (const move of [copyOps, swapOps]) {
      expect(move(layout, at("base", 0), at("num", 3))).toBeNull();
      expect(move(layout, at("base", 0), at("removed", 0))).toBeNull();
      expect(move(layout, at("base", 9), at("num", 2))).toBeNull();
    }
  });

  test("the history line names both keys and what they held", () => {
    expect(swapSummary(tiny(), at("base", 0), at("num", 3))).toBe("Swapped A on Base and 4 on Numbers");
  });
});

describe("copying and pasting", () => {
  test("a copy is a setBinding of a clone, so later edits to one don't reach the other", () => {
    const layout = tiny();
    const ops = copyOps(layout, at("base", 0), at("num", 0));
    expect(ops).toEqual([{ op: "setBinding", at: at("num", 0), binding: key("A") }]);
    const first = ops?.[0];
    expect(first?.op === "setBinding" && first.binding).not.toBe(layout.layers[0]?.bindings[0]);
  });

  test("copying onto itself or onto an identical key is nothing", () => {
    expect(copyOps(tiny(), at("base", 0), at("base", 0))).toBeNull();
    expect(copyOps(tiny(), at("base", 0), at("nav", 0))).toBeNull();
    expect(copyOps(tiny(), at("base", 9), at("nav", 0))).toBeNull();
  });

  test("a paste onto three keys is one op list that skips keys already holding it", () => {
    const targets = [at("base", 1), at("num", 2), at("nav", 0), at("nav", 3)];
    const ops = pasteOps(tiny(), key("ESCAPE"), targets);
    expect(ops?.map((op) => (op.op === "setBinding" ? `${op.at.layerId}:${op.at.position}` : ""))).toEqual(["base:1", "num:2", "nav:0", "nav:3"]);
    const out = applyOps(tiny(), ops ?? []);
    expect(out.ok && targets.every((t) => out.layout.layers.find((l) => l.id === t.layerId)?.bindings[t.position]?.kind === "key")).toBe(true);
    expect(pasteOps(tiny(), key("B"), [at("base", 1)])).toBeNull();
    expect(pasteOps(tiny(), key("B"), [])).toBeNull();
    expect(pasteOps(tiny(), key("B"), [at("base", 77)])).toBeNull();
  });

  test("pasting over the only copy of a function is refused by the validator, not silently applied", () => {
    const result = validate(tinyBoard, tiny(), pasteOps(tiny(), key("Z"), [at("num", 0)]) ?? []);
    expect(result.errors.map((e) => e.code)).toContain("function_lost");
  });

  test("summaries say what went where", () => {
    expect(copySummary(tiny(), at("base", 0), at("num", 0))).toBe("Copied A from Base onto the 1 key on Numbers");
    expect(pasteSummary(tiny(), key("ESCAPE"), [at("base", 0)])).toBe("Pasted Esc onto the A key on Base");
    expect(pasteSummary(tiny(), key("ESCAPE"), [at("base", 0), at("base", 1), at("num", 0)])).toBe("Pasted Esc onto 3 keys");
  });
});

describe("quick assign", () => {
  test("typed keys go to the selected keys in order, and extra keystrokes are dropped", () => {
    const targets = [at("base", 3), at("base", 1)];
    const ops = quickAssignOps(targets, ["Q", "W", "E"]);
    expect(ops).toEqual([
      { op: "setBinding", at: at("base", 3), binding: key("Q") },
      { op: "setBinding", at: at("base", 1), binding: key("W") },
    ]);
    expect(quickAssignSummary(tiny(), targets, ["Q", "W", "E"])).toBe("Typed 2 keys onto 2 selected keys");
  });

  test("no keystrokes or no selection is nothing", () => {
    expect(quickAssignOps([at("base", 0)], [])).toBeNull();
    expect(quickAssignOps([], ["Q"])).toBeNull();
  });
});
