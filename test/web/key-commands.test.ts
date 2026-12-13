import { expect, test } from "bun:test";
import { keyMove, moveBetween } from "../../src/web/chat/key-move.ts";
import { key, none, tinyLayout } from "../helpers/workload.ts";

const layout = tinyLayout([key("Q"), key("W"), key("A"), key("A")], [key("R"), key("X"), key("Z"), none]);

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
