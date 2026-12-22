// The board review's own checks (D-340): the validator's standing warnings, plus cheap standing checks it has no edit-diff rule for,
// as items sorted by user impact. Pure and deterministic: the same layout always gives the same items with the same ids, which is what
// lets a dismissal and a "fixed" tick follow a finding from one revision to the next.
import type { BoardDefinition } from "../boards/schema.ts";
import type { Slot } from "../layout/change.ts";
import { type KeptCall, keptDefinitions, parseCalls } from "../layout/kept-behaviours.ts";
import { fromQmk, fromZmk } from "../layout/keycodes.ts";
import { readNative } from "../layout/native-read.ts";
import type { Layout } from "../layout/schema.ts";
import { analyseErgonomics } from "./ergonomics.ts";
import { layerReturn } from "./layer-return.ts";
import { functionHomes, reachableLayers } from "./reachability.ts";
import type { Issue } from "./result.ts";
import { type ReviewItem, itemId } from "./review-item.ts";
import { standingIssues } from "./validate.ts";

export type ReviewSummary = { layers: number; keys: number; combos: number };

// Findings that are advice about how a layout feels, not something that is broken.
const HINT_CODES: ReadonlySet<string> = new Set(["homerow_same_hand_mods", "doubled_letter_tapdance", "tap_dance_same_action"]);
// Findings that stop the layout being built or saved as it is.
const ERROR_CODES: ReadonlySet<string> = new Set(["schema", "binding_count", "unknown_ref", "layer_limit"]);

const PRIORITY_BY_CODE: Readonly<Record<string, number>> = {
  layer_trap: 10,
  remapper_lockout: 10,
  layer_unreachable: 15,
  missing_enter: 20,
  missing_space: 20,
  missing_backspace: 20,
  missing_shift: 20,
  missing_escape: 20,
  combo_conflict: 25,
  macro_looks_like_secret: 25,
  awkward_shortcut: 45,
  homerow_same_hand_mods: 50,
  doubled_letter_tapdance: 55,
  tap_dance_same_action: 55,
  pinky_overload: 65,
  same_finger_hotspots: 65,
  keys_do_nothing: 80,
};

export function reviewItemPriority(item: Pick<ReviewItem, "kind" | "severity" | "code">): number {
  if (item.severity === "error") return 0;
  const known = PRIORITY_BY_CODE[item.code];
  if (known !== undefined) return known;
  if (item.code.startsWith("missing_letters_")) return 60;
  if (item.kind === "problem") return 30;
  if (item.kind === "suggestion") return 40;
  return 70;
}

export function sortReviewItems<T extends Pick<ReviewItem, "kind" | "severity" | "code">>(items: readonly T[]): T[] {
  return items
    .map((item, index) => ({ item, index, priority: reviewItemPriority(item) }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map((entry) => entry.item);
}

const layer = (id: string) => `{layer:${id}}`;
const key = (s: Slot) => `{key:${s.layerId}:${s.position}}`;
const keys = (slots: readonly Slot[]) => {
  const named = slots.slice(0, 4).map(key);
  if (slots.length > 4) return `${named.join(", ")} and ${slots.length - 4} more`;
  return named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named.at(-1)}` : (named[0] ?? "");
};

const joinOr = (items: readonly string[]) => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`);

// The validator's sentence is a good body but a poor row title, so the findings that read as advice get a short one of their own.
const TITLES: Readonly<Record<string, string>> = {
  homerow_same_hand_mods: "Rolling two letters can fire a home-row modifier",
  doubled_letter_tapdance: "A tap dance sits on a letter that doubles in words",
  tap_dance_same_action: "A tap dance has two slots that do the same thing",
  macro_looks_like_secret: "A macro types what looks like a password",
};

/** A finding's first sentence, so a row has a title whose full words are in the body. */
const firstSentence = (text: string): string => (/^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text).slice(0, 120);

export function layerTrapWords(doc: Layout, layerId: string, slots: readonly Slot[]) {
  const base = doc.layers[0];
  const home = base ? layer(base.id) : "the base layer";
  const route = layerReturn(doc, layerId);
  const title = `${layer(layerId)} has no direct return key`;
  if (!route) {
    const entry = slots.length ? ` You enter it from ${keys(slots)}.` : "";
    return { title, body: `You could get stuck on ${layer(layerId)}.${entry} Add a key that switches back to ${home}.` };
  }
  const down = key({ layerId: route.baseId, position: route.hold });
  const back = key({ layerId: route.baseId, position: route.tap });
  const wait = route.waitMs ? ` for over ${route.waitMs} ms` : "";
  return {
    title,
    body: `Start with all keys up and only ${layer(layerId)} active over ${home}. Press ${down} and hold it${wait} to open ${layer(route.viaId)}. While holding it, tap ${back} to return to ${home}. Then let go.`,
  };
}

function wording(doc: Layout, issue: Issue) {
  const base = doc.layers[0]?.id;
  if (issue.code === "layer_unreachable" && issue.layerId !== undefined) {
    return {
      title: `${layer(issue.layerId)} can't be reached`,
      body: `No key switches to ${layer(issue.layerId)}${base === undefined ? "" : ` from ${layer(base)}`}, so nothing on it can be used.`,
    };
  }
  if (issue.code === "layer_trap" && issue.layerId !== undefined) {
    return layerTrapWords(doc, issue.layerId, issue.slots ?? []);
  }
  const plain = issue.plain ?? issue.message;
  return { title: TITLES[issue.code] ?? firstSentence(plain), body: plain };
}

function fromIssue(doc: Layout, issue: Issue): ReviewItem {
  const slots = issue.slots ?? [];
  const layers = issue.layerId === undefined ? [] : [issue.layerId];
  const { title, body } = wording(doc, issue);
  const kind = HINT_CODES.has(issue.code) ? "hint" : "problem";
  return {
    id: itemId({ source: "check", code: issue.code, layers, keys: slots }),
    source: "check", kind, severity: kind === "hint" ? "info" : ERROR_CODES.has(issue.code) ? "error" : "warning",
    code: issue.code, title, body, keys: slots.map((s) => ({ layerId: s.layerId, position: s.position })), layers,
    proposalId: null, fixes: [], dismissedAt: null,
  };
}

const ALPHABET = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
const MIN_TYPING_LETTERS = 18;

const ESSENTIAL_KEYS: ReadonlyArray<{ code: string; name: string; keyCode?: string; shift?: true }> = [
  { code: "missing_enter", name: "Enter", keyCode: "ENTER" },
  { code: "missing_space", name: "Space", keyCode: "SPACE" },
  { code: "missing_backspace", name: "Backspace", keyCode: "BACKSPACE" },
  { code: "missing_shift", name: "Shift", shift: true },
  { code: "missing_escape", name: "Escape", keyCode: "ESCAPE" },
];

function reachableKeySignals(doc: Layout): { keyCodes: Set<string>; hasShift: boolean } {
  const reachable = reachableLayers(doc);
  const homes = functionHomes(doc, reachable);
  const keyCodes = new Set<string>();
  let hasShift = false;
  const recordKeyCode = (code: string | undefined) => {
    if (!code) return;
    keyCodes.add(code);
    if (code === "RETURN" || code === "KP_ENTER") keyCodes.add("ENTER");
    if (code === "LEFT_SHIFT" || code === "RIGHT_SHIFT") hasShift = true;
  };
  const checkModList = (mods: string) => {
    if (mods.split("+").some((m) => m === "LSFT" || m === "RSFT")) hasShift = true;
  };
  for (const fn of homes.keys()) {
    if (fn.startsWith("key:")) {
      const rest = fn.slice(4);
      const plus = rest.indexOf("+");
      const code = plus < 0 ? rest : rest.slice(0, plus);
      if (plus < 0) recordKeyCode(code);
      if (code === "LEFT_SHIFT" || code === "RIGHT_SHIFT") hasShift = true;
      if (plus >= 0) checkModList(rest.slice(plus + 1));
    } else if (fn.startsWith("mod:")) {
      checkModList(fn.slice(4));
    } else if (fn.startsWith("macro:")) {
      const macro = doc.macros.find((m) => m.id === fn.slice(6));
      for (const step of macro?.steps ?? []) {
        if ("code" in step && step.code !== undefined && !(step.mods?.length)) recordKeyCode(step.code);
        if ("mods" in step && step.mods?.some((m) => m === "LSFT" || m === "RSFT")) hasShift = true;
        if (step.op === "text") {
          for (const ch of step.text) {
            const upper = ch.toUpperCase();
            if (/^[A-Z]$/.test(upper)) recordKeyCode(upper);
            if (ch === " ") recordKeyCode("SPACE");
            if (ch === "\n") recordKeyCode("ENTER");
          }
        }
      }
    }
  }
  const kept = keptDefinitions(doc.passthrough);
  const recordZmkToken = (token: string | undefined) => {
    if (!token) return;
    if (/^(L|R|LEFT_|RIGHT_)(SFT|SHFT|SHIFT)$/.test(token)) hasShift = true;
    recordKeyCode(fromZmk(token)?.name);
  };
  const inspectZmkCall = (call: KeptCall, depth: number) => {
    if (depth > 4) return;
    if (call.name === "kp" || call.name === "sk" || call.name === "kt") {
      recordZmkToken(call.params[0]);
      return;
    }
    if (call.name === "mt" || call.name === "lt") {
      if (call.name === "mt") recordZmkToken(call.params[0]);
      recordZmkToken(call.params[1]);
      return;
    }
    const def = kept.get(call.name);
    if (!def) return;
    if (def.compatible === "zmk,behavior-hold-tap" && def.cells.length === 2) {
      for (let i = 0; i < 2; i++) {
        const cell = def.cells[i];
        const inner = cell?.length === 1 ? cell[0] : undefined;
        if (!inner) continue;
        const forwarded = call.params[i];
        inspectZmkCall(
          forwarded !== undefined && inner.params.length === 0 ? { name: inner.name, params: [forwarded] } : inner,
          depth + 1,
        );
      }
      return;
    }
    for (const cell of def.cells) {
      for (const inner of cell) {
        const forwarded = def.cells.length === 1 && cell.length === 1 && inner.params.length === 0 ? call.params : [];
        inspectZmkCall(forwarded.length > 0 ? { name: inner.name, params: [...forwarded] } : inner, depth + 1);
      }
    }
  };
  const inspectQmkNative = (source: string) => {
    const trimmed = source.trim();
    const direct = fromQmk(trimmed);
    if (direct) {
      recordKeyCode(direct.name);
      return;
    }
    const wrapped = /^(?:LT|MT)\([^,]+,\s*([A-Z0-9_]+)\)$/.exec(trimmed)
      ?? /^[A-Z0-9_]+_T\(\s*([A-Z0-9_]+)\s*\)$/.exec(trimmed);
    if (wrapped?.[1]) recordKeyCode(fromQmk(wrapped[1])?.name);
    if (/MOD_[LR]SFT|^[LR]?SFT_T\(/.test(trimmed)) hasShift = true;
  };
  const inspectNative = (binding: Layout["layers"][number]["bindings"][number]) => {
    if (binding.kind !== "native") return;
    const reading = readNative(binding, kept, true);
    if (reading.kind !== "unknown") {
      const steps = reading.kind === "steps" ? reading.steps : reading.tapSteps;
      for (const step of steps) {
        if (step.kind === "oneShot" && step.mods.some((m) => m === "LSFT" || m === "RSFT")) hasShift = true;
      }
    }
    if (binding.firmware === "zmk") {
      for (const call of parseCalls(binding.source) ?? []) inspectZmkCall(call, 0);
    } else if (binding.firmware === "qmk") {
      inspectQmkNative(binding.source);
    }
  };
  for (const layer of doc.layers) {
    if (!reachable.has(layer.id)) continue;
    for (const binding of layer.bindings) inspectNative(binding);
  }
  for (const combo of doc.combos) {
    const live = combo.layerIds === "all" ? [...reachable].length > 0 : combo.layerIds.some((id) => reachable.has(id));
    if (live) inspectNative(combo.output);
  }
  return { keyCodes, hasShift };
}

function missingKeys(board: BoardDefinition, doc: Layout): ReviewItem[] {
  const { keyCodes, hasShift } = reachableKeySignals(doc);
  const missingLetters = ALPHABET.filter((letter) => !keyCodes.has(letter));
  const reachableLetters = ALPHABET.length - missingLetters.length;
  if (reachableLetters < MIN_TYPING_LETTERS) return [];

  const out: ReviewItem[] = [];
  const kanataEscCovered = board.firmware === "kanata" && doc.firmware === "kanata";
  for (const essential of ESSENTIAL_KEYS) {
    if (essential.keyCode === "ESCAPE" && kanataEscCovered) continue;
    const present = essential.shift ? hasShift : essential.keyCode !== undefined && keyCodes.has(essential.keyCode);
    if (present) continue;
    out.push({
      id: itemId({ source: "check", code: essential.code, layers: [], keys: [] }),
      source: "check", kind: "problem", severity: "warning", code: essential.code,
      title: `No ${essential.name} key is reachable`,
      body: `No reachable key or combo sends ${essential.name}. If that is on purpose, hide this finding. Otherwise place ${essential.name} on a reachable key.`,
      keys: [], layers: [], proposalId: null, fixes: [], dismissedAt: null,
    });
  }

  if (missingLetters.length > 0) {
    const code = `missing_letters_${missingLetters.join("").toLowerCase()}`;
    const single = missingLetters.length === 1;
    out.push({
      id: itemId({ source: "check", code, layers: [], keys: [] }),
      source: "check", kind: "hint", severity: "info", code,
      title: single ? `No ${missingLetters[0]} key is reachable` : `Missing letters: ${missingLetters.join(", ")}`,
      body: `This layout reaches ${reachableLetters} of 26 letters, but no reachable key or combo sends ${joinOr(missingLetters)}. If that is on purpose, hide this finding.`,
      keys: [], layers: [], proposalId: null, fixes: [], dismissedAt: null,
    });
  }
  return out;
}

/** Keys that do nothing on the base layer: nothing bound, or transparent with no layer beneath to fall through to. */
function emptyKeys(doc: Layout, board: BoardDefinition): ReviewItem[] {
  const base = doc.layers[0];
  if (base === undefined) return [];
  const empty = base.bindings.flatMap((b, position) => (position < board.keyCount && (b.kind === "none" || b.kind === "transparent") ? [position] : []));
  if (empty.length === 0) return [];
  const slots = empty.map((position) => ({ layerId: base.id, position }));
  return [{
    id: itemId({ source: "check", code: "keys_do_nothing", layers: [], keys: slots }),
    source: "check", kind: "hint", severity: "info", code: "keys_do_nothing",
    title: `${empty.length} ${empty.length === 1 ? "key does" : "keys do"} nothing on ${layer(base.id)}`,
    body: `${keys(slots)} ${empty.length === 1 ? "is" : "are"} empty on ${layer(base.id)}. Pressing ${empty.length === 1 ? "it" : "them"} types nothing.`,
    keys: slots, layers: [], proposalId: null, fixes: [], dismissedAt: null,
  }];
}

function ergonomicHints(board: BoardDefinition, doc: Layout): ReviewItem[] {
  const ergo = analyseErgonomics(board, doc);
  if (!ergo) return [];
  const out: ReviewItem[] = [];
  if (ergo.awkwardShortcuts.length > 0) {
    const slots = [...new Map(ergo.awkwardShortcuts.flatMap((s) => s.slots).map((s) => [`${s.layerId}:${s.position}`, s])).values()];
    const names = ergo.awkwardShortcuts.slice(0, 3).map((s) => s.shortcut).join(", ");
    const first = ergo.awkwardShortcuts[0]!;
    out.push({
      id: itemId({ source: "check", code: "awkward_shortcut", layers: [], keys: slots }),
      source: "check", kind: "hint", severity: "info", code: "awkward_shortcut",
      title: ergo.awkwardShortcuts.length === 1 ? `${first.shortcut} needs the same finger twice` : `${ergo.awkwardShortcuts.length} common shortcuts share one finger with their modifier`,
      body: `${names} put the modifier and letter on the ${first.finger.replaceAll("-", " ")} with no opposite-hand ${first.modifier} key. Add ${first.modifier} on the other hand or move one of the keys.`,
      keys: slots, layers: [], proposalId: null, fixes: [], dismissedAt: null,
    });
  }
  if (ergo.pinkyPct >= 22) {
    out.push({
      id: itemId({ source: "check", code: "pinky_overload", layers: [], keys: [] }),
      source: "check", kind: "hint", severity: "info", code: "pinky_overload",
      title: `Pinkies carry ${ergo.pinkyPct}% of estimated typing load`,
      body: `Estimated static frequency puts ${ergo.pinkyPct}% of key presses on your pinky fingers. Moving high-frequency keys such as Enter, Backspace, Shift or common letters toward stronger fingers or thumbs reduces strain.`,
      keys: [], layers: [], proposalId: null, fixes: [], dismissedAt: null,
    });
  }
  if (ergo.sameFingerBigramPct >= 9 && ergo.topSameFingerPairs.length > 0) {
    const top = ergo.topSameFingerPairs.slice(0, 3);
    const slots = [...new Map(top.flatMap((p) => p.slots).map((s) => [`${s.layerId}:${s.position}`, s])).values()];
    const pairsText = top.map((p) => `${p.pair} (${p.finger.replaceAll("-", " ")})`).join(", ");
    out.push({
      id: itemId({ source: "check", code: "same_finger_hotspots", layers: [], keys: slots }),
      source: "check", kind: "hint", severity: "info", code: "same_finger_hotspots",
      title: `High same-finger bigram load (${ergo.sameFingerBigramPct}%)`,
      body: `Common letter pairs share one finger: ${pairsText}. Moving one letter in a top pair to a neighbouring finger reduces same-finger jumps.`,
      keys: slots, layers: [], proposalId: null, fixes: [], dismissedAt: null,
    });
  }
  return out;
}

export function reviewChecks(board: BoardDefinition, doc: Layout): { items: ReviewItem[]; summary: ReviewSummary } {
  const items = new Map<string, ReviewItem>();
  for (const item of [...standingIssues(board, doc).map((i) => fromIssue(doc, i)), ...missingKeys(board, doc), ...ergonomicHints(board, doc), ...emptyKeys(doc, board)]) {
    // Two issues about the same layer and keys are one finding to the person.
    if (!items.has(item.id)) items.set(item.id, item);
  }
  return { items: sortReviewItems([...items.values()]), summary: { layers: doc.layers.length, keys: board.keyCount, combos: doc.combos.length } };
}
