import { expect, test } from "bun:test";
import { firstExercise, practiceProgress, practicePrompt } from "../../src/web/lab/practice-prompt.ts";

const base = { id: "starter", title: "Starter", why: "Practice", text: "[hold s, press j] ab cd" };

test("the passage chooser shows the first real pair or run of keys", () => {
  expect(firstExercise({ ...base, steps: [{ kind: "hold", key: "s", then: "j" }] })).toEqual({ hold: "s", taps: "j" });
  expect(firstExercise({ ...base, steps: [{ kind: "text", text: "asasas sasasa" }] })).toEqual({ hold: null, taps: "asasas" });
  expect(firstExercise({ ...base, text: "123456789" })).toEqual({ hold: null, taps: "123456" });
  expect(firstExercise(base)).toBeNull();
});

test("structured hold instructions stay separate from the words to type", () => {
  const hold = { kind: "hold", key: "s", then: "j" } as const;
  expect(practicePrompt({ ...base, steps: [hold, { kind: "text", text: "ab " }, { kind: "text", text: "cd" }] })).toEqual({
    holds: [hold], text: "ab cd",
  });
  expect(practicePrompt({ ...base, steps: [hold] })).toEqual({ holds: [hold], text: "" });
  expect(practicePrompt(base)).toEqual({ holds: [], text: base.text });
  expect(practicePrompt({ ...base, steps: [{ kind: "text", text: base.text }] })).toEqual({ holds: [], text: base.text });
});

test("a typo marks the expected letter and backspace clears it", () => {
  const text = "when i sit";
  expect(practiceProgress(text, "whex i s")).toEqual({
    runs: [{ text: "whe", missed: false }, { text: "n", missed: true }, { text: " i s", missed: false }], rest: "it",
  });
  expect(practiceProgress(text, "whe")).toEqual({ runs: [{ text: "whe", missed: false }], rest: "n i sit" });
  expect(practiceProgress(text, text)).toEqual({ runs: [{ text, missed: false }], rest: "" });
});

test("a short word or an extra space does not mark every following word wrong", () => {
  expect(practiceProgress("when i sit", "wh  i s")).toEqual({
    runs: [{ text: "wh", missed: false }, { text: "en", missed: true }, { text: " i s", missed: false }], rest: "it",
  });
  expect(practiceProgress("a b", "a  b")).toEqual({ runs: [{ text: "a b", missed: false }], rest: "" });
});

test("extra letters typed past a word are marked as mistakes", () => {
  expect(practiceProgress("when i", "whenx ")).toEqual({
    runs: [{ text: "when", missed: false }, { text: "x", missed: true }, { text: " ", missed: false }], rest: "i",
  });
});
