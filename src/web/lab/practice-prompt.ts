import type { LabPassage } from "../../api/lab.ts";

export type PracticePassage = "starter" | "home-row-rolls" | "home-row-holds" | "finger-drill";
export type PracticeGuide = { hold: string | null; taps: string };
export type ShowGuide = (guide: PracticeGuide) => () => void;

export function firstExercise(passage: LabPassage): PracticeGuide | null {
  const { holds, text } = practicePrompt(passage);
  const first = holds[0];
  if (first) return { hold: first.key, taps: first.then };
  const taps = /^[a-z0-9]{1,6}/i.exec(text.trimStart())?.[0];
  return taps ? { hold: null, taps } : null;
}

export function practicePrompt(passage: LabPassage) {
  const holds = passage.steps?.filter((step) => step.kind === "hold") ?? [];
  const text = passage.steps?.filter((step) => step.kind === "text").map((step) => step.text).join("").trim() ?? passage.text;
  return { holds, text };
}

export function practiceProgress(text: string, typed: string) {
  const runs: { text: string; missed: boolean }[] = [];
  let cursor = 0;
  const pushRun = (chunk: string, missed: boolean) => {
    if (!chunk) return;
    const last = runs.at(-1);
    if (last?.missed === missed) last.text += chunk;
    else runs.push({ text: chunk, missed });
  };
  const mark = (missed: boolean) => {
    const next = text[cursor];
    if (next === undefined) return;
    pushRun(next, missed);
    cursor++;
  };
  for (const word of typed.matchAll(/(\S+)(\s*)/g)) {
    if (cursor === text.length) break;
    const letters = word[1] ?? "";
    let extra = "";
    for (const letter of letters) {
      if (text[cursor] === " " || cursor === text.length) {
        extra += letter;
        continue;
      }
      mark(text[cursor] !== letter);
    }
    if (extra) pushRun(extra, true);
    if (word[2]) {
      while (text[cursor] && text[cursor] !== " ") mark(true);
      while (text[cursor] === " ") mark(false);
    }
  }
  return { runs, rest: text.slice(cursor) };
}
