import { describe, expect, test } from "bun:test";
import data from "../src/generated/boards.json";
import { centimetres, fingersOf, finder, stitch } from "../src/keyboard/thread.ts";
import type { Board } from "../src/keyboard/types.ts";
import { type Press, example, longestHold, read, survivors } from "../src/keyboard/typing.ts";

const boards = data.boards as unknown as Record<string, Board>;
const laptop = boards.laptop as Board;
const text = (presses: Press[], limit: number) => read(presses, limit).tokens.map((token) => token.text).join("");
const press = (code: string, char: string, down: number, up: number): Press => ({ code, char, down, up, deletes: 0 });
const SCRIPT = ["my keyboard is perfect", "my keyboard is fine", "my keyboard is the problem"];

describe("reading typing back with holds under the home row", () => {
  test("rolling a slow S into D gives Option-D and loses the S", () => {
    const roll = [press("KeyE", "e", 0, 90), press("KeyS", "s", 100, 315), press("KeyD", "d", 275, 362), press("KeyA", "a", 400, 480)];
    expect(read(roll, 200).tokens).toEqual([
      { text: "e", kind: "typed" }, { text: "s", kind: "lost" }, { text: "∂", kind: "changed" }, { text: "a", kind: "typed" },
    ]);
    expect(text(roll, 216)).toBe("esda");
  });

  test("held Command turns the next letter into a shortcut, held Shift into a capital", () => {
    expect(read([press("KeyD", "d", 0, 300), press("KeyW", "w", 100, 180)], 200).tokens[1]).toEqual({ text: "⌘W", kind: "shortcut" });
    expect(read([press("KeyF", "f", 0, 300), press("KeyU", "u", 100, 180)], 200).tokens[1]).toEqual({ text: "U", kind: "changed" });
  });

  test("a limit above the longest hold always gives the sentence back", () => {
    const typed = example(SCRIPT);
    const longest = longestHold(typed) as Press;
    expect(text(typed, longest.up - longest.down + 1)).toBe("my keyboard is the problem");
    expect(read(typed, longest.up - longest.down).misfires).toBe(1);
  });

  test("a held Backspace counts as one trip and removes every letter it deleted", () => {
    const typed = [press("KeyA", "a", 0, 50), press("KeyB", "b", 60, 90), { code: "Backspace", char: "", down: 100, up: 900, deletes: 2 }, press("KeyC", "c", 950, 990)];
    expect(survivors(typed)).toMatchObject({ kept: [{ char: "c" }], trips: 1 });
    expect(text(typed, 200)).toBe("c");
  });
});

describe("following the fingers", () => {
  const fingers = fingersOf(laptop);
  const travel = (presses: Press[], board: Board, fixed: boolean) => centimetres(stitch(presses, fingers, fixed), finder(board, fixed));

  test("home-row letters and Space cost nothing", () => {
    expect(stitch(example(["a sad lad"]), fingers, false)).toEqual([]);
  });

  test("one trip to a key goes there and back, however often it is pressed", () => {
    const once = stitch(example(["aa", "a"]), fingers, false);
    expect(once).toHaveLength(2);
    expect(stitch(example(["aaaa", "a"]), fingers, false)).toHaveLength(2);
  });

  test("a finger that is still out goes straight to its next key", () => {
    expect(stitch(example(["un"]), fingers, false).map(({ from, to }) => [from, to])).toEqual([
      [{ home: "right-index" }, { code: "KeyU" }], [{ code: "KeyU" }, { code: "KeyN" }], [{ code: "KeyN" }, { home: "right-index" }],
    ]);
  });

  test("moving Backspace to the thumb shortens the same sentence on every keyboard", () => {
    const typed = example(SCRIPT);
    const before = travel(typed, laptop, false);
    expect(travel(typed, laptop, true)).toBeLessThan(before);
    for (const board of Object.values(boards)) {
      const find = finder(board, true);
      const missing = stitch(typed, fingers, true).filter(({ from, to }) => find(from) === null || find(to) === null);
      expect({ board: board.name, missing }).toEqual({ board: board.name, missing: [] });
    }
  });
});
