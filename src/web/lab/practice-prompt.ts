import type { LabPassage } from "../../api/lab.ts";

export function practicePrompt(passage: LabPassage) {
  const holds = passage.steps?.filter((step) => step.kind === "hold") ?? [];
  const text = passage.steps?.filter((step) => step.kind === "text").map((step) => step.text).join("").trim() ?? passage.text;
  return { holds, text };
}

export function practiceProgress(text: string, typed: string) {
  const runs: { text: string; missed: boolean }[] = [];
  let cursor = 0;
  const mark = (missed: boolean) => {
    const next = text[cursor];
    if (next === undefined) return;
    const last = runs.at(-1);
    if (last?.missed === missed) last.text += next;
    else runs.push({ text: next, missed });
    cursor++;
  };
  for (const word of typed.matchAll(/(\S+)(\s*)/g)) {
    if (cursor === text.length) break;
    const letters = word[1] ?? "";
    for (const letter of letters) {
      if (text[cursor] === " " || cursor === text.length) break;
      mark(text[cursor] !== letter);
    }
    if (word[2]) {
      while (text[cursor] && text[cursor] !== " ") mark(true);
      while (text[cursor] === " ") mark(false);
    }
  }
  return { runs, rest: text.slice(cursor) };
}
