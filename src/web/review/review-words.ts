// How the board review's words are drawn (D-340): a title or body carries `{key:<layerId>:<position>}` and `{layer:<layerId>}` markers,
// which the screen draws as caps and chips; the marker, the counts and the line under the config name in words. Pure.
import type { ChatProviderStatus } from "../../api/http.ts";
import type { BoardReview, ReviewTypingEvidence } from "../../api/review.ts";
import { sortReviewItems } from "../../validation/review-checks.ts";
import type { ReviewItem } from "../../validation/review-item.ts";
import { CONFIG_GONE } from "../history/useVersions.ts";
import { formatWhen } from "../history/words.ts";
import { type PageFailure, pageFailure, wayOutFor } from "../shell/unexpected.ts";

/** A message as a sentence that ends in a full stop. */
export const sentence = (text: string): string => text.trim().replace(/([^.!?])$/, "$1.");

export type Segment = { kind: "text"; text: string } | { kind: "key"; layerId: string; position: number } | { kind: "layer"; layerId: string };

const MARKER = /\{(key|layer):([^{}:]+)(?::(\d+))?\}/g;

/** A title or body as text, caps and chips, in order. A marker the engine left malformed reads as its text. */
export function segments(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKER)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ kind: "text", text: text.slice(last, at) });
    const [, kind, layerId, position] = m as unknown as [string, string, string, string | undefined];
    if (kind === "key" && position !== undefined) out.push({ kind: "key", layerId, position: Number(position) });
    else if (kind === "layer" && position === undefined) out.push({ kind: "layer", layerId });
    else out.push({ kind: "text", text: m[0] });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function reviewCoverage({ layers, keys, combos }: BoardReview["checks"]["summary"]): string {
  return `${plural(layers, "layer", "layers")}, ${plural(keys, "key", "keys")}, ${plural(combos, "combo", "combos")} checked`;
}

/** The items that show: not hidden. */
export const shownItems = (review: Pick<BoardReview, "items">): ReviewItem[] => review.items.filter((i) => i.dismissedAt === null);

/** Counts every visible item, including suggestions nested under findings. */
export function markerWords(review: Pick<BoardReview, "items">): string | null {
  const shown = shownItems(review);
  if (!shown.length && review.items.length) return plural(review.items.length, "hidden finding", "hidden findings");
  const problems = shown.filter((i) => i.kind === "problem").length;
  const hints = shown.filter((i) => i.kind === "hint").length;
  const suggestions = shown.filter((i) => i.kind === "suggestion").length;
  const parts = [
    ...(problems > 0 ? [plural(problems, "problem", "problems")] : []),
    ...(hints > 0 ? [plural(hints, "hint", "hints")] : []),
    ...(suggestions > 0 ? [plural(suggestions, "suggestion", "suggestions")] : []),
  ];
  return parts.length === 0 ? null : parts.join(" · ");
}

/** Problems, then suggestions (each right under what it fixes when that is shown), then hints, ranked by impact. */
export function grouped(review: Pick<BoardReview, "items">): { problems: ReviewItem[]; suggestions: ReviewItem[]; hints: ReviewItem[] } {
  const shown = sortReviewItems(shownItems(review));
  return {
    problems: shown.filter((i) => i.kind === "problem"),
    suggestions: shown.filter((i) => i.kind === "suggestion"),
    hints: shown.filter((i) => i.kind === "hint"),
  };
}

export function typingEvidenceSummary(evidence: ReviewTypingEvidence): string {
  const base = `Observed in your latest typing session: ${plural(evidence.misfires, "misfire", "misfires")} (${plural(evidence.errors, "total error", "total errors")}).`;
  const cmp = evidence.comparison;
  if (!cmp) return evidence.testedProposals > 0 ? `${base} ${plural(evidence.testedProposals, "timing fix", "timing fixes")} tested on your recording.` : base;
  const scope = cmp.revisionChanged ? "after your last change" : "on the same layout";
  if (cmp.verdict === "improved") return `${base} Misfires fell from ${cmp.misfiresBefore} to ${cmp.misfiresAfter} ${scope}.`;
  if (cmp.verdict === "regressed") return `${base} Misfires rose from ${cmp.misfiresBefore} to ${cmp.misfiresAfter} ${scope}. Consider reverting or adjusting the change.`;
  return `${base} Unchanged from the previous session (${cmp.misfiresBefore} ${plural(cmp.misfiresBefore, "misfire", "misfires")}).`;
}

export const foundBy = (source: ReviewItem["source"]): string => (source === "check" ? "Local check" : "Full review");

/** The suggestions that fix an item, so they sit under it. */
export const fixesFor = (review: BoardReview, id: string): ReviewItem[] => shownItems(review).filter((i) => i.kind === "suggestion" && i.fixes.includes(id));

// A key with no legend says nothing as a cap, so the review says where it is instead, in the board's own rows (D-340).
const ROW_PLACES: Readonly<Record<string, string>> = {
  function: "on the function row", number: "on the number row", top: "on the top row", home: "on the home row",
  bottom: "on the bottom row", lower: "on the lowest row", thumb: "by the thumbs",
};

/** Where a key sits, in words: "on the function row", "by the thumbs". */
export function placeOf(position: number, rows: Readonly<Record<string, readonly number[]>>): string {
  const row = Object.entries(rows).find(([, positions]) => positions.includes(position))?.[0];
  if (row === undefined) return "elsewhere on the board";
  return ROW_PLACES[row] ?? `on the ${row} row`;
}

/** "5 on the function row, 4 by the thumbs": keys counted by where they sit, most first; one key is just its place. */
export function placeWords(positions: readonly number[], rows: Readonly<Record<string, readonly number[]>>): string {
  const counts = new Map<string, number>();
  for (const p of positions) {
    const place = placeOf(p, rows);
    counts.set(place, (counts.get(place) ?? 0) + 1);
  }
  if (positions.length === 1) return [...counts.keys()][0] ?? "";
  // A stable sort keeps the board's own row order among places with the same count.
  return [...counts].sort((a, b) => b[1] - a[1]).map(([place, n]) => `${n} ${place}`).join(", ");
}

/**
 * Why there are no suggestions, and what to do (R4-10). `unavailable` with no model recorded means none is set up, so only the setup helps.
 * With a model recorded, the provider refused the account (a key it rejects, no credits, no access). That is fixed in the model setup or at
 * the provider, so it offers the setup, Add credits when the code says the account ran out, and Try again for after it is fixed at the
 * provider, where keyloom can't see it (#288 review). Anything else that stopped the look can be tried again. By the code, never the text.
 */
export type AiMissingAction = "credits" | "set_up" | "switch" | "set_up_other" | "check_status" | "retry";
export type AiMissing = { words: string; actions: readonly AiMissingAction[]; refused: boolean; reasonShown?: true };
/**
 * `canSwitch` is false when --provider or KEYLOOM_PROVIDER fixes the model, so no other one can take the review, and while the provider
 * status is unread, so a lock is not known yet. `nowOn` names the provider keyloom uses now when it is no longer the one the look failed
 * on (a switch in chat since): Try again runs on that one, so the words say so and offer no switch. `status.unread` is a provider status
 * that couldn't be read, which the words say beside Check again (R7-05); `status.readyOther` is whether another model is set up, so the
 * words name the button the panel shows: Switch to {model}, or Set up another model.
 */
export function aiMissingWords(ai: BoardReview["ai"], canSwitch = true, nowOn: string | null = null, status: { unread?: boolean; readyOther?: boolean } = {}): AiMissing {
  if (ai.status === "unavailable" && ai.model === null) return { words: "Suggestions need a model, and none is set up.", actions: ["set_up"], refused: false };
  // A used-up plan stays used up until it resets, so Try again alone is no way on: another model is, as in chat (R5-04, R6-01). The
  // reason is Codex's reset sentence in keyloom's words, so it shows in place, not behind Details.
  if (ai.status === "unavailable" && ai.code === "usage_limit") {
    const why = ai.reason === null ? "" : ` ${sentence(ai.reason)}`;
    if (nowOn !== null) return { words: `Your Codex usage limit was reached, so there are no suggestions this time.${why} keyloom now uses ${nowOn}, so Try again runs the review on ${nowOn}.`, actions: ["retry"], refused: false, reasonShown: true };
    if (status.unread === true) return { words: `Your Codex usage limit is reached, so there are no suggestions this time.${why} keyloom couldn't read which models are set up, so it can't offer another one yet. Check again, or try again once the limit lifts.`, actions: ["check_status", "retry"], refused: false, reasonShown: true };
    if (!canSwitch) return { words: `Your Codex usage limit is reached, so there are no suggestions this time.${why} Try again once the limit lifts.`, actions: ["retry"], refused: false, reasonShown: true };
    if (status.readyOther === false) return { words: `Your Codex usage limit is reached, so there are no suggestions this time.${why} Set up another model, or try again once the limit lifts.`, actions: ["set_up_other", "retry"], refused: false, reasonShown: true };
    return { words: `Your Codex usage limit is reached, so there are no suggestions this time.${why} Switch to another model, or try again once the limit lifts.`, actions: ["switch", "retry"], refused: false, reasonShown: true };
  }
  if (ai.status === "unavailable" && ai.code === "no_credits") {
    return { words: "The model account is out of credits, so there are no suggestions this time. Add credits, then try again.", actions: ["credits", "set_up", "retry"], refused: true };
  }
  if (ai.status === "unavailable") {
    return { words: "The model provider refused this key or account, so there are no suggestions this time. Fix the account or change the key, then try again.", actions: ["set_up", "retry"], refused: true };
  }
  return { words: "keyloom's own look didn't finish, so there are no suggestions this time.", actions: ["retry"], refused: false };
}

/** The provider a look failed on, by its code: `usage_limit` comes only from Codex (src/agent/codex/errors.ts). Null when not known. */
export const failedProvider = (ai: BoardReview["ai"]): ChatProviderStatus["providers"][number]["id"] | null => (ai.code === "usage_limit" ? "codex" : null);

/**
 * The ready providers a review can switch to: none while the status is unread or a lock fixes the model, and never the one in use or the
 * one the look failed on, so a switch can't lead back to a used-up plan (R6-01 review).
 */
export function switchTargets(status: ChatProviderStatus | null, failedOn: ChatProviderStatus["providers"][number]["id"] | null): ChatProviderStatus["providers"][number]["id"][] {
  if (status === null || status.lockedBy !== null) return [];
  const active = status.active?.provider;
  return status.providers.filter((p) => p.ready && p.id !== active && p.id !== failedOn).map((p) => p.id);
}

/**
 * Why Apply on a suggestion did not change the config, and the way on (R4-07). Only an answer of 400 or more proves nothing was applied.
 * A suggestion made for an earlier version, or one the validator now refuses, can't be applied by asking again, so it offers a fresh
 * review; one that is no longer open says so the same way; any other refusal can be tried again. Anything else (no answer, an answer the
 * page couldn't read, or a failure after the Apply landed) leaves the outcome unknown, so the page reads the proposals again before it
 * offers Apply. By the server's code only, never its text.
 */
export type ApplyFailure = { words: string; action: "fresh_review" | "retry" | "check" | "show" };

/** The Apply landed but the page couldn't read the new layout, so the board still shows the old one (#288 review). */
export const APPLIED_NOT_SHOWN: ApplyFailure = { words: "Applied. keyloom couldn't show the new layout yet.", action: "show" };
/** Show the new layout failed again (R5-09): the change is still applied, so the words say that, with why, and the button stays. */
export function appliedNotShown(error: unknown): ApplyFailure {
  const why = error instanceof Error && error.message.trim() !== "" ? ` ${sentence(error.message)}` : "";
  return { words: `Applied. keyloom still couldn't show the new layout.${why}`, action: "show" };
}
export function applyFailureWords(error: { code: string | undefined; status: number; message: string }): ApplyFailure {
  if (error.status < 400) return { words: "keyloom didn't confirm this Apply, so it may have gone through. Check before applying it again.", action: "check" };
  if (error.code === "stale_base" || error.code === "validation_failed") return { words: "This suggestion no longer fits your config, so nothing was applied.", action: "fresh_review" };
  if (error.code === "not_found" || error.code === "not_open") return { words: "This suggestion is no longer open, so nothing was applied.", action: "fresh_review" };
  // A review suggestion that no longer preserves the config is refused as usage; a fresh review makes one that does.
  if (error.code === "usage") return { words: "This suggestion no longer fits your config, so nothing was applied.", action: "fresh_review" };
  return { words: `Nothing was applied: ${error.message}`, action: "retry" };
}

/** The review request that failed, so its Try again repeats that one request (R5-03, R5-10). */
export type ReviewAction = "load" | "run" | "dismiss" | "restore" | "stop";

/**
 * What a failed review request offers (R5-10). No answer, or a server fault, may pass: Try again repeats the same request. A refusal
 * (400, 404) would be refused again, because the review changed under the page (a run already going, an item gone), so the button reads
 * the review again instead. A read that failed is always tried again. By the status and code only, never the text.
 */
export type ReviewProblem = { words: string; button: "Try again" | "Read the review again"; next: "repeat" | "reload" };
export function reviewProblemWords(action: ReviewAction, error: { code: string | undefined; status: number; message: string }): ReviewProblem {
  const what = action === "load" ? "keyloom couldn't read this config's review." : action === "run" ? "keyloom couldn't start the review." : action === "stop" ? "keyloom couldn't stop the review." : action === "dismiss" ? "keyloom couldn't hide that." : "keyloom couldn't show that again.";
  const refused = action !== "load" && error.status >= 400 && error.status < 500;
  if (refused) return { words: `${what} ${sentence(error.message)}`, button: "Read the review again", next: "reload" };
  // Each of these requests is safe to repeat: a second run replaces the first, and hiding a hidden item hides it.
  // A server fault's own words ("internal error") say nothing to a person; its detail is in the server's log.
  return { words: `${what} ${error.status < 400 ? "The server didn't answer." : "It hit an unexpected error."}`, button: "Try again", next: "repeat" };
}

/**
 * A review read that failed (R9-06), decided by the failure's code through `wayOutFor`, never by status alone. An exception gets Try again,
 * Restart keyloom and the log; keyloom's catch-all 404 or an answer this page can't read gets Restart keyloom alone, because reading
 * again fails the same way; a config deleted in another window (the route's own `not_found`) says so, with Restart keyloom, which opens
 * the page on the configs keyloom has. Anything else, such as no answer, keeps Try again.
 */
export type ReviewLoadProblem = { words: string; way: "retry" | "unexpected" | "gone" };
export function reviewLoadProblem(failure: PageFailure, status: number): ReviewLoadProblem {
  const what = "keyloom couldn't read this config's review.";
  if (wayOutFor(failure, true) !== null) return { words: `${what} ${failure.message}`, way: "unexpected" };
  if (failure.code === "not_found") return { words: CONFIG_GONE, way: "gone" };
  return { words: `${what} ${status < 400 ? "The server didn't answer." : sentence(failure.message)}`, way: "retry" };
}

/**
 * A provider switch that failed, kept with its code (R10-07): keyloom's words first, then the failure's own sentence. The review offers
 * Try again where a second press can pass, and Restart keyloom where it can't (`RetryOrRestart`).
 */
export function switchFailure(providerName: string, error: unknown): PageFailure {
  const failure = pageFailure(error, "");
  return { ...failure, message: `keyloom couldn't switch to ${providerName}.${failure.message.trim() === "" ? "" : ` ${sentence(failure.message)}`}` };
}

const TRIGGER: Record<BoardReview["trigger"], string> = { connect: "when the keyboard connected", apply: "after your change", import: "when it was imported", manual: "when you asked" };

/** When a review was made, in a headline: "just now", "today at 14:02", "Mon 10:00". */
export function reviewWhen(checkedAt: number, now: number): string {
  return formatWhen(checkedAt, now).replace(/^Just now$/, "just now").replace(/^(Today|Yesterday) /, (_, day: string) => `${day.toLowerCase()} at `);
}

export type ReviewHeadlineState =
  | { kind: "unavailable" }
  | { kind: "looking" }
  | { kind: "none" }
  | { kind: "stale"; reason: string | null }
  | { kind: "done"; trigger: BoardReview["trigger"]; checkedAt: number };

/**
 * The board review's headline and its one lead sentence (D-670). The headline names the state as it is, so a config nobody has looked
 * at never reads "looked over" (R1-02).
 */
export function reviewHeadline(state: ReviewHeadlineState, configName: string, now: number): { title: string; lead: string } {
  switch (state.kind) {
    case "unavailable":
      return { title: "Review unavailable", lead: "The last results are withheld until this config's review can be read." };
    case "looking":
      return { title: "Looking over…", lead: `Checking ${configName} without changing your layout or keyboard.` };
    case "none":
      return { title: "Not looked over yet", lead: `Check ${configName} for problems and choose which suggestions to apply.` };
    case "stale":
      return { title: "Review out of date", lead: state.reason ?? "Run a fresh review to check the current version." };
    case "done":
      return { title: `Looked over ${reviewWhen(state.checkedAt, now)}`, lead: `keyloom checked this config's source ${TRIGGER[state.trigger]} and checks again after each change.` };
  }
}
