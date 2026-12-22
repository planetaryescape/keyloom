// ⌘K commands (24#how-it-fits, D-315): when what's typed names something keyloom can just do, the bar offers it as a row above
// "Ask keyloom", and Enter runs it. Matching is plain words, not a model, so it works with no model set up and never guesses wide.

import type { KeyEdit } from "./key-move.ts";
import type { LayerReturn } from "../../validation/layer-return.ts";
import type { PracticePassage } from "../lab/practice-prompt.ts";

export type Command =
  | KeyEdit
  | { kind: "review"; label: string; detail: string; guide?: LayerReturn & { findingId: string; layerId: string } }
  | { kind: "sync-status"; label: string; detail: string }
  | { kind: "proposals"; label: string; detail: string }
  | { kind: "settings"; label: string; detail: string }
  | { kind: "history"; label: string; detail: string }
  | { kind: "library"; label: string; detail: string }
  | { kind: "combos"; label: string; detail: string }
  | { kind: "heatmap"; label: string; detail: string }
  | { kind: "lab"; label: string; detail: string; passage?: PracticePassage }
  | { kind: "new-config"; label: string; detail: string }
  | { kind: "switch"; id: string; label: string; detail: string }
  | { kind: "put-on"; id: string; name: string; label: string; detail: string };

export type CommandContext = {
  configs: readonly { id: string; name: string; onKeyboard: boolean }[];
  /** The config on screen. */
  currentId: string;
  /** "Moonlander", for "Put X on your Moonlander". */
  boardName: string;
};

const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const has = (text: string, ...any: string[]) => any.some((w) => new RegExp(`(^| )${w}( |$)`).test(text));
const WATCH_TYPING = /^(?:(?:please|(?:can|could|would|will) you(?: please)?) )?(?:watch|observe|check|monitor) (?:me type|me typing|my typing|how i type)(?: for (?:a bit|a minute|a few minutes))?(?: and (.+?))?(?: please)?$/;
const TYPING_GOALS = [
  /^(?:suggest|recommend) (?:some )?(?:improvements|changes|fixes|better keys)(?: to my (?:(?:keyboard )?layout|typing))?$/,
  /^give (?:me )?(?:some )?(?:feedback|suggestions)$/,
  /^(?:help me improve|tell me how to improve)(?: my typing)?$/,
  /^(?:show|tell) me what to (?:fix|change|improve)$/,
];
function wantsPractice(phrase: string): boolean {
  const request = WATCH_TYPING.exec(phrase);
  if (!request) return false;
  const goal = request[1];
  return !goal || TYPING_GOALS.some((pattern) => pattern.test(goal));
}
export const isWatchTypingRequest = (text: string): boolean => wantsPractice(words(text));
export const TYPING_LAB = { kind: "lab", label: "Typing lab", detail: "Choose a passage and try timing fixes" } satisfies Command;

const BOARD_TARGET = "(?:my|this) (?:keyboard(?: layout)?|config|layout|keymap)";
const REVIEW_QUESTION = new RegExp(`^(?:what (?:can|could|should) i (?:fix|improve|change)(?: (?:on|in|about) ${BOARD_TARGET})?|(?:what s|what is|is anything|anything) wrong (?:with|in|on) ${BOARD_TARGET}|(?:are there )?any (?:issues|problems) (?:with|in|on) ${BOARD_TARGET}|(?:can|could|would|will) you(?: please)? (?:review|check|audit|inspect|diagnose|look over) ${BOARD_TARGET}(?: for (?:issues|problems))?)$`);
const REVIEW_REQUEST = new RegExp(`^(?:please )?(?:(?:review|check|audit|inspect|diagnose|look over) ${BOARD_TARGET}(?: for (?:issues|problems))?|show me what needs fixing|what needs fixing|find (?:issues|problems) (?:with|in|on) ${BOARD_TARGET}|run (?:a )?(?:board )?review)$`);
const REVIEW = { kind: "review", label: "Review this config", detail: "See checks and findings for this config" } satisfies Command;

// Chapter 24's ways in: "typing lab", "test my home row mods", "how fast are my fingers".
const LAB = (t: string) => has(t, "lab", "typing", "test", "finger drill", "finger speed", "fingers speed", "how fast") || /\bfingers?\b.*\b(speed|fast|slow)\b/.test(t);
const NEW_CONFIG = (t: string) => /\b(new|make|create|add|start)\b.*\b(config|layout)\b/.test(t) || /\b(config|layout)\b.*\bnew\b/.test(t);
const PUT_ON = (t: string) => /\bput\b.*\bon\b/.test(t) || has(t, "flash", "sync", "use") || /\bon (the|my|your) keyboard\b/.test(t);
const SWITCH = (t: string) => has(t, "switch", "open", "edit", "go to", "show", "change to");

/** The commands what's typed asks for, best first; at most four, so "Ask keyloom" stays in reach. */
export function matchCommands(text: string, ctx: CommandContext): Command[] {
  const t = words(text);
  if (t.length < 2) return [];
  if (wantsPractice(t)) return [TYPING_LAB];
  if (has(t, "watch", "observe", "monitor") && has(t, "type", "typing")) return [];
  const out: Command[] = [];
  const request = t.replace(/^(open|show|go to) (my |the )?/, "");
  const current = ctx.configs.find((c) => c.id === ctx.currentId);
  const destination = ctx.configs.some((c) => c.id !== ctx.currentId && words(c.name) === request) ? "" : request;
  if (destination === "review" || destination === "board review" || REVIEW_QUESTION.test(destination) || (destination && REVIEW_REQUEST.test(t))) return [REVIEW];
  const syncNow = /^(?:sync(?: now)?|retry sync)$/.test(t);
  const status = syncNow || /^(?:check )?(?:keyboard|sync) status$/.test(request);
  if (status && destination) {
    const selected = ctx.configs.find((c) => c.onKeyboard && c.id !== ctx.currentId);
    if (syncNow && selected && current) return [putOn(current, ctx.boardName)];
    return [{ kind: "sync-status", label: "Keyboard status", detail: selected ? `See how ${selected.name} is syncing` : "Check what’s on your keyboard and what to do next" }];
  }
  if (destination === "proposals") out.push({ kind: "proposals", label: "Proposals", detail: "Preview changes waiting for your decision" });
  if (destination === "settings" || destination === "model settings") out.push({ kind: "settings", label: "Settings", detail: "Choose a model, colours and keyboard behaviour" });
  if (destination === "history" || destination === "version history") out.push({ kind: "history", label: "History", detail: "Compare or restore saved versions" });
  if (destination === "library") out.push({ kind: "library", label: "Library", detail: "Find macros, tap dances and timing profiles" });
  if (destination === "combos") out.push({ kind: "combos", label: "Combos", detail: "See keys that work together" });
  if (destination === "heatmap" || destination === "usage heatmap" || destination === "key usage") out.push({ kind: "heatmap", label: "Usage heatmap", detail: "Show estimated or recorded key usage on each layer" });
  if (LAB(t)) {
    if (/^test (?:my )?home row (?:mods|rolls|modifiers)$/.test(t)) out.push({ ...TYPING_LAB, passage: "home-row-rolls", detail: "Try typing neighbouring letters with one hand" });
    else if (/^test (?:my )?home row holds$/.test(t)) out.push({ ...TYPING_LAB, passage: "home-row-holds", detail: "Try holding letters for shortcuts" });
    else if (/^(?:how fast (?:are my fingers|is each finger)|finger speed|finger drill)$/.test(t)) out.push({ ...TYPING_LAB, passage: "finger-drill", detail: "Try the keys for each finger" });
    else out.push(TYPING_LAB);
  }
  if (NEW_CONFIG(t)) out.push({ kind: "new-config", label: "New config", detail: `Another layout for your ${ctx.boardName}, kept beside this one` });

  // A config is named when its whole name is in the text; longer names first, so "Colemak DH" wins over "Colemak".
  const named = [...ctx.configs]
    .filter((c) => {
      const n = words(c.name);
      return n.length >= 2 && (` ${t} `).includes(` ${n} `);
    })
    .sort((a, b) => b.name.length - a.name.length);
  const putting = !status && PUT_ON(t);
  for (const c of named) {
    if (putting && !c.onKeyboard) out.push(putOn(c, ctx.boardName));
    else if (!putting && c.id !== ctx.currentId) out.push({ kind: "switch", id: c.id, label: `Switch to ${c.name}`, detail: c.onKeyboard ? `The config on your ${ctx.boardName}` : "Edit it; your keyboard keeps what it runs" });
  }
  // "Put this on the keyboard" names no config: it means the one on screen.
  if (putting && named.length === 0 && current !== undefined && !current.onKeyboard && /\b(this|it|keyboard)\b/.test(t)) {
    out.push(putOn(current, ctx.boardName));
  }
  // "switch to colemak" with no exact name still says what can be switched to, when a word of the text starts a config's name.
  if (named.length === 0 && SWITCH(t)) {
    for (const c of ctx.configs) {
      if (c.id === ctx.currentId) continue;
      const first = words(c.name).split(" ")[0] ?? "";
      if (first.length >= 3 && t.split(" ").some((w) => w.length >= 3 && first.startsWith(w))) {
        out.push({ kind: "switch", id: c.id, label: `Switch to ${c.name}`, detail: c.onKeyboard ? `The config on your ${ctx.boardName}` : "Edit it; your keyboard keeps what it runs" });
      }
    }
  }
  return out.slice(0, 4);
}

function putOn(config: CommandContext["configs"][number], board: string): Command {
  return { kind: "put-on", id: config.id, name: config.name, label: `Put ${config.name} on your ${board}`, detail: "Review before changing which config syncs" };
}

export function defaultCommandIndex(text: string, rows: readonly Command[]): number {
  const draft = text.trim();
  if (rows.length === 0) return 0;
  if (rows[0]?.kind === "key-move" || rows[0]?.kind === "remap") return 0;
  if (rows[0]?.kind === "lab" && isWatchTypingRequest(draft)) return 0;
  if (rows[0]?.kind === "review" && (rows[0].guide || REVIEW_QUESTION.test(words(draft)))) return 0;
  if (/[?？]/.test(draft) || draft.split(/\s+/).length > 6) return rows.length;
  if (rows[0]?.kind === "lab" && /^how fast\b.*\bfingers?[.!]*$/i.test(draft)) return 0;
  return /^(who|what|where|when|why|which|whose|can|could|would|should|is|are|am|does|do|did|has|have|will|how)\b/i.test(draft) ? rows.length : 0;
}
