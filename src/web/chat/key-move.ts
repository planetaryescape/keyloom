import type { ChatSelection } from "../../api/http.ts";
import { keyWords } from "../../layout/describe.ts";
import { kanataName, keyCodeInfo, type KeyCode } from "../../layout/keycodes.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { keyPressTitle, modWords, physicalKeyName } from "../card/card-words.ts";
import { bindingSummary, MODIFIER_KEY, sameBinding } from "../editor/draft.ts";
import { matchingKeys, namedOutputs } from "../editor/move-targets.ts";
import { modOfKey } from "../panel/slots.ts";
import { keyLabel, layerName } from "./proposal-facts.ts";

export type KeyMove = {
  kind: "key-move";
  layerId: string;
  from: number;
  to: number;
  copy: boolean;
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
  return { kind: "choose-key", layerId, question, positions, choose: (position) => positions.includes(position) ? resolve(position) : null };
}

export type PickKey = (position: number) => boolean;
export type MovePath = Pick<KeyMove, "kind" | "from" | "to" | "copy" | "layerId"> | Pick<Remap, "kind" | "from" | "layerId"> | Pick<KeyChoice, "kind" | "layerId" | "positions">;

export function movePath(move: { command: KeyMove; revision: string } | null, current: KeyEdit | null, revision: string, layerId: string | undefined): KeyEdit | null {
  if (move && move.revision !== revision) return null;
  const request = move?.command ?? current;
  return request && request.layerId === layerId ? request : null;
}

const SWAP = /^(?:please )?(?:swap|exchange) ([^?？\r\n]{1,32}) (?:and|with) ([^?？\r\n]{1,32}?)[.!]?$/i;
const COPY = /^(?:please )?copy ([^?？\r\n]{1,32}) (?:to|onto) ([^?？\r\n]{1,32}?)[.!]?$/i;
const SELECTED = /^(?:please )?(swap|exchange|copy)(?: (?:these|the selected)(?: keys)?| them)?[.!]?$/i;

const REMAP = /^(?:please )?(?:change|map|remap|set) ([^?？\r\n]{1,32}) to ([^?？\r\n]{1,32}?)[.!]?$/i;
const MAKE = /^(?:please )?make ([^?？\r\n]{1,65}?)[.!]?$/i;

function changedTap(original: Binding, code: KeyCode, firmware: Layout["firmware"]): Binding | null {
  if (firmware === "kanata" && !kanataName(code)) return null;
  const mod = modOfKey(code);
  if (original.kind === "holdTap") {
    if (mod || original.tap.macroId || original.tap.mods?.length || original.tap.code === code) return null;
    if (firmware === "qmk" && !keyCodeInfo(code).qmkBasic) return null;
    return { ...original, tap: { code } };
  }
  if (original.kind === "modifier") {
    if (original.mods.length !== 1 || original.mods[0] === mod) return null;
  } else if (original.kind !== "key" || original.mods?.length || original.code === code) return null;
  return mod ? { kind: "modifier", mods: [mod] } : { kind: "key", code };
}

function remapRequest(text: string, layout: Layout, layerId: string, selection: ChatSelection | null): Remap | KeyQuestion | null {
  const phrase = text.trim().replace(/[ \t]+/g, " ");
  const request = REMAP.exec(phrase);
  const make = MAKE.exec(phrase)?.[1];
  if (!request && !make) return null;
  const layer = layout.layers.find((candidate) => candidate.id === layerId);
  if (!layer || (selection && (selection.layerId !== layerId || selection.positions.length !== 1))) return null;
  const matches = matchingKeys(layout, layerId);
  const resolve = (name: string, output: string): Remap | KeyQuestion | null => {
    const codes = namedOutputs(output);
    if (!codes.length) return null;
    const positions = selection && /^(this key|this|it)$/i.test(name) ? selection.positions : matches(name);
    if (selection && !positions.includes(selection.positions[0] ?? -1)) return null;
    return resolveKey<Remap | OutputChoice>(layerId, `Which ${name} should send ${output}?`, selection?.positions ?? positions, (position) => {
      const original = layer.bindings[position];
      if (!original) return null;
      const before = keyLabel(layout, { layerId, position });
      const remap = (code: KeyCode): Remap | null => {
        const binding = changedTap(original, code, layout.firmware);
        if (!binding) return null;
        return { kind: "remap", layerId, from: position, binding, label: "Edit key", detail: `${before} → ${moveAction(binding, layout)} · ${layerName(layout, layerId)}` };
      };
      if (codes.length === 1 && codes[0]) return remap(codes[0]);
      const options = codes.map((code) => ({ code, edit: remap(code) }));
      if (!options.some(({ edit }) => edit)) return null;
      return { kind: "choose-output", layerId, question: `Which ${output} should ${before} send?`, from: position, options };
    });
  };
  if (request?.[1] && request[2]) return resolve(request[1], request[2]);
  if (!make) return null;
  const words = make.split(" ");
  let found: Remap | KeyQuestion | null = null;
  for (let i = 1; i < words.length; i++) {
    const result = resolve(words.slice(0, i).join(" "), words.slice(i).join(" ").replace(/^(?:send|act as) /i, ""));
    if (!result) continue;
    if (found) return null;
    found = result;
  }
  return found;
}

function moveRequest(text: string, layout: Layout, layerId: string, selection: ChatSelection | null): KeyMove | KeyChoice | null {
  const request = text.trim().replace(/[ \t]+/g, " ");
  if (selection) {
    const action = SELECTED.exec(request)?.[1]?.toLowerCase();
    if (selection.layerId !== layerId || selection.positions.length !== 2 || !action) return null;
    const [from, to] = selection.positions;
    if (from === undefined || to === undefined) return null;
    if (action === "copy") {
      return resolveKey(layerId, "Copy from which key?", selection.positions, (position) =>
        moveBetween(layout, layerId, position, position === from ? to : from, true));
    }
    return moveBetween(layout, layerId, from, to, false);
  }
  const copying = COPY.exec(request);
  const match = copying ?? SWAP.exec(request);
  if (!match?.[1] || !match[2]) return null;
  const matches = matchingKeys(layout, layerId);
  const sources = matches(match[1]);
  const targets = matches(match[2]);
  if (!targets.length) return null;
  const source = copying ? `Copy from which ${match[1]}?` : `Which ${match[1]}?`;
  const target = copying ? `Copy to which ${match[2]}?` : `Which ${match[2]}?`;
  return resolveKey(layerId, source, sources, (from) =>
    resolveKey(layerId, target, targets, (to) => moveBetween(layout, layerId, from, to, !!copying)));
}

export function keyRequest(text: string, layout: Layout, layerId: string, selection: ChatSelection | null): KeyEdit | KeyQuestion | null {
  return moveRequest(text, layout, layerId, selection) ?? remapRequest(text, layout, layerId, selection);
}

export function keyRemap(text: string, layout: Layout, layerId: string, selection: ChatSelection | null): Remap | null {
  const result = remapRequest(text, layout, layerId, selection);
  return result?.kind === "remap" ? result : null;
}

export function keyMove(text: string, layout: Layout, layerId: string, selection: ChatSelection | null): KeyMove | null {
  const result = moveRequest(text, layout, layerId, selection);
  return result?.kind === "key-move" ? result : null;
}

export function moveAction(binding: Binding, layout: Layout): string {
  if (layout.firmware === "kanata") {
    if (binding.kind === "key" && !binding.mods?.length) return physicalKeyName(binding.code) ?? binding.code;
    if (binding.kind === "modifier" && binding.mods.length === 1 && binding.mods[0]) {
      const code = MODIFIER_KEY[binding.mods[0]];
      return physicalKeyName(code) ?? code;
    }
  }
  if (binding.kind === "key" && !binding.mods?.length) return keyWords(binding.code);
  if (binding.kind === "holdTap" && !binding.tap.macroId && !binding.tap.mods?.length) {
    const hold = "mods" in binding.hold ? modWords(binding.hold.mods) : layerName(layout, binding.hold.layerId);
    return `Tap ${keyWords(binding.tap.code)}, hold ${hold}`;
  }
  if (binding.kind === "tapDance" || binding.kind === "holdTap") return keyPressTitle(binding, layout);
  return bindingSummary(binding, layout);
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
    kind: "key-move", layerId, from, to, copy,
    label: copy ? "Preview copy" : "Preview swap",
    detail: `${before} ${copy ? "→" : "⇄"} ${after} · ${layerName(layout, layerId)}`,
  };
}
