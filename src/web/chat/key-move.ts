import { z } from "zod";
import type { ChatSelection } from "../../api/http.ts";
import { keyWords } from "../../layout/describe.ts";
import { ZMK_HOLD_TAP_OPTIONS } from "../../layout/firmware-names.ts";
import { defaultOf, OPTIONS, type OptionBoard } from "../../layout/firmware-options.ts";
import { readKanataProfile } from "../../layout/kanata/profiles.ts";
import { kanataName, keyCodeInfo, type KeyCode } from "../../layout/keycodes.ts";
import type { Binding, HoldTapProfile, Layer, Layout, Mod } from "../../layout/schema.ts";
import { keyPressTitle, physicalKeyName, sidedModWords, tapPhrase } from "../card/card-words.ts";
import { readChord } from "../editor/chord.ts";
import { bindingSummary, sameBinding, sortMods } from "../editor/draft.ts";
import { holdCopy, tapSwap, type MoveMode } from "../editor/move-ops.ts";
import { matchingKeys, namedOutputs, singleKeyCode } from "../editor/move-targets.ts";
import type { Demonstration } from "../keyboard/demonstration.ts";
import { modOfKey } from "../panel/slots.ts";
import { keyLabel, layerName } from "./proposal-facts.ts";

export type KeyMove = {
  kind: "key-move";
  layerId: string;
  from: number;
  to: number;
  mode: MoveMode;
  label: string;
  detail: string;
};

export type Remap = {
  kind: "remap";
  layerId: string;
  from: number;
  binding: Binding;
  label: string;
  detail: string;
};

export type KeyEdit = KeyMove | Remap;
export type OutputChoice = {
  kind: "choose-output";
  layerId: string;
  question: string;
  from: number;
  options: readonly { code: KeyCode; edit: Remap | null }[];
};
export type KeyChoice = {
  kind: "choose-key";
  layerId: string;
  question: string;
  positions: readonly number[];
  choose: (position: number) => KeyEdit | KeyQuestion | null;
};
export type KeyQuestion = KeyChoice | OutputChoice;

function resolveKey<T extends KeyEdit | OutputChoice>(layerId: string, question: string, positions: readonly number[], resolve: (position: number) => T | KeyChoice | null): T | KeyChoice | null {
  if (positions.length === 0) return null;
  if (positions.length === 1 && positions[0] !== undefined) return resolve(positions[0]);
  if (!positions.some((position) => resolve(position) !== null)) return null;
  return { kind: "choose-key", layerId, question, positions, choose: (position) => positions.includes(position) ? resolve(position) : null };
}

export type PickKey = (position: number) => boolean;
type Highlight = Pick<KeyChoice, "kind" | "layerId" | "positions"> & { reveal?: number; demo?: Demonstration; instruction?: string };
export type MovePath = Pick<KeyMove, "kind" | "from" | "to" | "mode" | "layerId"> | Pick<Remap, "kind" | "from" | "layerId"> | Highlight;

export const moveTitle = { copy: "Copy", copyHold: "Copy hold", swapBindings: "Swap", swapTaps: "Swap taps" } as const;

export function movePath(move: { command: KeyMove; revision: string } | null, current: KeyEdit | null, revision: string, layerId: string | undefined): KeyEdit | null {
  if (move && move.revision !== revision) return null;
  const request = move?.command ?? current;
  return request && request.layerId === layerId ? request : null;
}

const SWAP = /^(?:please )?(?:swap|exchange) ([^?？\r\n]{1,32}) (?:and|with) ([^?？\r\n]{1,32}?)[.!]?$/i;
const TAPS = /^(?:please )?(?:swap|exchange) (?:just )?(?:the )?taps (?:on |of |for )?([^?？\r\n]{1,32}) (?:and|with) ([^?？\r\n]{1,32}?)[.!]?$/i;
const TYPED = /^(?:please )?(?:swap|exchange) what ([^?？\r\n]{1,32}) and ([^?？\r\n]{1,32}) type[.!]?$/i;
const SELECTED_TAPS = /^(?:please )?(?:swap|exchange) (?:just )?(?:(?:these|their|the|the selected) )?taps[.!]?$/i;
const COPY = /^(?:please )?copy ([^?？\r\n]{1,32}) (?:to|onto) ([^?？\r\n]{1,32}?)[.!]?$/i;
const SELECTED = /^(?:please )?(swap|exchange|copy)(?: (?:these|the selected)(?: keys)?| them)?[.!]?$/i;
const COPY_HOLD = /^(?:please )?copy (?:just )?(?:the )?hold (?:from|on|of) ([^?？\r\n]{1,32}?) (?:to|onto) ([^?？\r\n]{1,32}?)[.!]?$/i;
const HELD_KEY = /^(?:please )?copy (?:just )?([^?？\r\n]{1,32}?)(?:['’]s)? hold (?:to|onto) ([^?？\r\n]{1,32}?)[.!]?$/i;
export function requestsSelectedHold(text: string) {
  return /^(?:please )?copy (?:just )?(?:the )?hold[.!]?$/i.test(text.trim().replace(/[ \t]+/g, " "));
}

function movePhrase(text: string) {
  const hold = COPY_HOLD.exec(text) ?? HELD_KEY.exec(text);
  if (hold) return { match: hold, action: "copy hold" } as const;
  const copy = COPY.exec(text);
  if (copy) return { match: copy, action: "copy" } as const;
  const taps = TAPS.exec(text) ?? TYPED.exec(text);
  if (taps) return { match: taps, action: "tap swap" } as const;
  return { match: SWAP.exec(text), action: "swap" } as const;
}

const REMAP = /^(?:please )?(?:change|map|remap|set) ([^?？\r\n]{1,32}) to ([^?？\r\n]{1,56})$/i;
const MAKE = /^(?:please )?make ([^?？\r\n]{1,64}[^ ?？\r\n])$/i;

export function tapOutput(name: string): { codes: readonly KeyCode[]; mods: Mod[] } | null {
  const plain = namedOutputs(name);
  if (plain.length) return { codes: plain, mods: [] };
  const { mods, rest } = readChord(name);
  if (!mods.length || !rest || rest === "+" || new Set(mods).size !== mods.length) return null;
  const codes = namedOutputs(rest);
  if (codes.length !== 1 || !codes[0] || modOfKey(codes[0])) return null;
  return { codes, mods: sortMods(mods) };
}

function outputName(name: string) {
  return /[.!]$/.test(name) && !tapOutput(name) ? name.slice(0, -1).trimEnd() : name;
}

function remapPairs(phrase: string): [string, string][] {
  const match = REMAP.exec(phrase);
  if (match?.[1] && match[2]) return [[match[1], outputName(match[2])]];
  const make = MAKE.exec(phrase)?.[1];
  if (!make) return [];
  const words = make.split(" ");
  const pairs: [string, string][] = [];
  for (let i = 1; i < words.length; i++) {
    if (i === 1 && words.length > 2 && /^(?:left|right) /i.test(make) && namedOutputs(words.slice(0, 2).join(" ")).length) continue;
    pairs.push([words.slice(0, i).join(" "), outputName(words.slice(i).join(" ").replace(/^(?:send|act as) /i, ""))]);
  }
  return pairs;
}

export function namedKeys(text: string) {
  const phrase = text.trim().replace(/[ \t]+/g, " ");
  const { match: move, action } = movePhrase(phrase);
  const known = (a: string, b: string) => a.toLowerCase() !== b.toLowerCase() && namedOutputs(a).length > 0 && namedOutputs(b).length > 0;
  if (move?.[1] && move[2] && known(move[1], move[2])) {
    return { action, names: [move[1], move[2]], output: null };
  }
  const options = remapPairs(phrase).filter(([a, b]) => a.toLowerCase() !== b.toLowerCase() && namedOutputs(a).length && tapOutput(b));
  const pair = options[0];
  return options.length === 1 && pair ? { action: "remap", names: [pair[0]], output: pair[1] } : null;
}

function changedTap(original: Binding, code: KeyCode, mods: Mod[], firmware: Layout["firmware"]): Binding | null {
  if (firmware === "kanata" && !kanataName(code)) return null;
  const mod = modOfKey(code);
  const tap = mods.length ? { code, mods } : { code };
  if (original.kind === "holdTap") {
    if (mod || original.tap.macroId || original.tap.mods?.length || (!mods.length && original.tap.code === code)) return null;
    if (firmware === "qmk" && (mods.length || !keyCodeInfo(code).qmkBasic)) return null;
    return { ...original, tap };
  }
  if (original.kind === "modifier") {
    if (original.mods.length !== 1 || original.mods[0] === mod) return null;
  } else if (original.kind === "key") {
    if (original.mods?.length || (!mods.length && original.code === code)) return null;
  } else if (original.kind !== "none") return null;
  return mod ? { kind: "modifier", mods: [mod] } : { kind: "key", ...tap };
}

function remapAt(layout: Layout, layer: Layer, position: number, code: KeyCode, mods: Mod[]): Remap | null {
  const original = layer.bindings[position];
  const binding = original && changedTap(original, code, mods, layout.firmware);
  if (!binding) return null;
  const layerId = layer.id;
  const before = keyLabel(layout, { layerId, position });
  return { kind: "remap", layerId, from: position, binding, label: "Edit key", detail: `${before} → ${moveAction(binding, layout)} · ${layerName(layout, layerId)}` };
}

export function placeOutput(layout: Layout, layerId: string, label: string, code: KeyCode, mods: Mod[]): KeyChoice | null {
  const layer = layout.layers.find((candidate) => candidate.id === layerId);
  if (!layer) return null;
  const free: number[] = [];
  const used: number[] = [];
  layer.bindings.forEach((binding, index) => {
    if (!changedTap(binding, code, mods, layout.firmware)) return;
    if (binding.kind === "none") free.push(index);
    else used.push(index);
  });
  const positions = [...free, ...used];
  if (!positions.length) return null;
  return {
    kind: "choose-key", layerId, positions, question: `Pick a key for ${label} on ${layerName(layout, layerId)}`,
    choose: (position) => positions.includes(position) ? remapAt(layout, layer, position, code, mods) : null,
  };
}

function remapRequest(text: string, layout: Layout, layerId: string, selection: ChatSelection | null, lookup = matchingKeys): Remap | KeyQuestion | null {
  const pairs = remapPairs(text.trim().replace(/[ \t]+/g, " "));
  if (!pairs.length) return null;
  const layer = layout.layers.find((candidate) => candidate.id === layerId);
  if (!layer || (selection && (selection.layerId !== layerId || selection.positions.length !== 1))) return null;
  const matches = lookup(layout, layerId);
  const resolve = (name: string, output: string): Remap | KeyQuestion | null => {
    const target = tapOutput(output);
    if (!target) return null;
    const { codes, mods } = target;
    const positions = selection && /^(this key|this|it)$/i.test(name) ? selection.positions : matches(name);
    if (selection && !positions.includes(selection.positions[0] ?? -1)) return null;
    return resolveKey<Remap | OutputChoice>(layerId, `Which ${name} should send ${output}?`, selection?.positions ?? positions, (position) => {
      const remap = (code: KeyCode) => remapAt(layout, layer, position, code, mods);
      if (codes.length === 1 && codes[0]) return remap(codes[0]);
      const options = codes.map((code) => ({ code, edit: remap(code) }));
      if (!options.some(({ edit }) => edit)) return null;
      const before = keyLabel(layout, { layerId, position });
      return { kind: "choose-output", layerId, question: `Which ${output} should ${before} send?`, from: position, options };
    });
  };
  let found: Remap | KeyQuestion | null = null;
  for (const [name, output] of pairs) {
    const result = resolve(name, output);
    if (!result) continue;
    if (found) return null;
    found = result;
  }
  return found;
}

function moveRequest(text: string, layout: Layout, layerId: string, selection: ChatSelection | null, lookup = matchingKeys): KeyMove | KeyChoice | null {
  const request = text.trim().replace(/[ \t]+/g, " ");
  if (selection) {
    const action = SELECTED_TAPS.test(request) ? "taps" : requestsSelectedHold(request) ? "copy hold" : SELECTED.exec(request)?.[1]?.toLowerCase();
    if (selection.layerId !== layerId || selection.positions.length !== 2 || !action) return null;
    const [from, to] = selection.positions;
    if (from === undefined || to === undefined) return null;
    if (action === "copy hold") {
      const source = (index: number) => holdMove(layout, layerId, index, index === from ? to : from);
      return resolveKey(layerId, "Copy the hold from which key?", selection.positions.filter((index) => source(index)), source);
    }
    if (action === "copy") {
      return resolveKey(layerId, "Copy from which key?", selection.positions, (position) =>
        moveBetween(layout, layerId, position, position === from ? to : from, true));
    }
    return action === "taps" ? tapMove(layout, layerId, from, to) : moveBetween(layout, layerId, from, to, false);
  }
  const { match, action } = movePhrase(request);
  const copying = action === "copy" || action === "copy hold";
  if (!match?.[1] || !match[2]) return null;
  const matches = lookup(layout, layerId);
  const sources = matches(match[1]);
  const targets = matches(match[2]);
  if (!targets.length) return null;
  const source = copying ? `Copy from which ${match[1]}?` : `Which ${match[1]}?`;
  const target = copying ? `Copy to which ${match[2]}?` : `Which ${match[2]}?`;
  return resolveKey(layerId, source, sources, (from) =>
    resolveKey(layerId, target, targets, (to) => {
      if (action === "copy hold") return holdMove(layout, layerId, from, to);
      if (action === "tap swap") return tapMove(layout, layerId, from, to);
      return moveBetween(layout, layerId, from, to, copying);
    }));
}

export function keyRequest(text: string, layout: Layout, layerId: string, selection: ChatSelection | null, lookup = matchingKeys): KeyEdit | KeyQuestion | null {
  return moveRequest(text, layout, layerId, selection, lookup) ?? remapRequest(text, layout, layerId, selection, lookup);
}

export function keyRemap(text: string, layout: Layout, layerId: string, selection: ChatSelection | null): Remap | null {
  const result = remapRequest(text, layout, layerId, selection);
  return result?.kind === "remap" ? result : null;
}

export function keyMove(text: string, layout: Layout, layerId: string, selection: ChatSelection | null): KeyMove | null {
  const result = moveRequest(text, layout, layerId, selection);
  return result?.kind === "key-move" ? result : null;
}

export function heldAction(binding: Extract<Binding, { kind: "holdTap" }>, layout: Layout) {
  return "mods" in binding.hold
    ? sidedModWords(binding.hold.mods)
    : layerName(layout, binding.hold.layerId);
}

const milliseconds = z.number().int().positive();
const qmkTerm = OPTIONS.find((option) => option.firmware === "qmk" && option.key === "TAPPING_TERM");

function holdTime(profile: HoldTapProfile, layout: Layout, board: Pick<OptionBoard, "settingDefaults">) {
  if (profile.firmware === "kanata") {
    const read = readKanataProfile(profile);
    return read.ok ? read.spec.holdMs : undefined;
  }
  const term = profile.firmware === "zmk"
    ? profile.options["tapping-term-ms"] ?? ZMK_HOLD_TAP_OPTIONS.get(profile.id)?.["tapping-term-ms"]
    : profile.options.TAPPING_TERM ?? layout.settings.find((s) => s.firmware === "qmk" && s.key === "TAPPING_TERM")?.value
      ?? (qmkTerm && defaultOf(qmkTerm, board));
  return milliseconds.safeParse(term).data;
}

export function holdTiming(binding: Extract<Binding, { kind: "holdTap" }>, layout: Layout, board: Pick<OptionBoard, "settingDefaults">, format: "time" | "profile" = "profile") {
  const profile = layout.holdTapProfiles.find((p) => p.id === binding.profileId);
  if (!profile) return "Unknown timing";
  const term = holdTime(profile, layout, board);
  if (term === undefined) return profile.name;
  return format === "profile" ? `${profile.name} · ${term} ms` : `${term} ms`;
}

export function moveAction(binding: Binding, layout: Layout): string {
  const code = singleKeyCode(binding);
  if (code) return physicalKeyName(code);
  if (binding.kind === "holdTap") {
    const tap = binding.tap.macroId || binding.tap.mods?.length ? tapPhrase(binding.tap, layout) : keyWords(binding.tap.code);
    return `Tap ${tap}, hold ${heldAction(binding, layout)}`;
  }
  if (binding.kind === "tapDance" || binding.kind === "key" || binding.kind === "modifier") return keyPressTitle(binding, layout);
  return bindingSummary(binding, layout);
}

export function holdMove(layout: Layout, layerId: string, from: number, to: number): KeyMove | null {
  const copy = holdCopy(layout, { layerId, position: from }, { layerId, position: to });
  if (!copy) return null;
  return {
    kind: "key-move", layerId, from, to, mode: "copyHold",
    label: "Preview hold",
    detail: `${keyLabel(layout, copy.op.from)} → ${keyLabel(layout, copy.op.to)} · Hold for ${heldAction(copy.source, layout)}`,
  };
}

export function tapMove(layout: Layout, layerId: string, from: number, to: number): KeyMove | null {
  const swap = tapSwap(layout, { layerId, position: from }, { layerId, position: to });
  if (!swap) return null;
  return {
    kind: "key-move", layerId, from, to, mode: "swapTaps",
    label: "Preview tap swap",
    detail: `${swap.fromLabel} ⇄ ${swap.toLabel} · Holds stay in place`,
  };
}

export function moveBetween(layout: Layout, layerId: string, from: number, to: number, copy: boolean): KeyMove | null {
  const layer = layout.layers.find((candidate) => candidate.id === layerId);
  if (!layer || from === to) return null;
  const label = (position: number) => keyLabel(layout, { layerId, position });
  const a = layer.bindings[from];
  const b = layer.bindings[to];
  if (!a || !b || sameBinding(a, b)) return null;
  const first = label(from);
  const second = label(to);
  const before = first === second ? moveAction(a, layout) : first;
  const after = first === second ? moveAction(b, layout) : second;
  return {
    kind: "key-move", layerId, from, to, mode: copy ? "copy" : "swapBindings",
    label: copy ? "Preview copy" : "Preview swap",
    detail: `${before} ${copy ? "→" : "⇄"} ${after} · ${layerName(layout, layerId)}`,
  };
}
