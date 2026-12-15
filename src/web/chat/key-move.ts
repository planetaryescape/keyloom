import type { ChatSelection } from "../../api/http.ts";
import { keyWords } from "../../layout/describe.ts";
import { kanataName, keyCodeInfo, type KeyCode } from "../../layout/keycodes.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { keyPressTitle, modWords, physicalKeyName } from "../card/card-words.ts";
import { bindingSummary, MODIFIER_KEY, sameBinding } from "../editor/draft.ts";
import { keysOnLayer, moveTargets, namedOutput } from "../editor/move-targets.ts";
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
export type MovePath = Pick<KeyMove, "kind" | "from" | "to" | "copy" | "layerId"> | Pick<Remap, "kind" | "from" | "layerId">;

export function movePath(move: { command: KeyMove; revision: string } | null, current: KeyEdit | null, revision: string, layerId: string | undefined): KeyEdit | null {
  if (move && move.revision !== revision) return null;
  const request = move?.command ?? current;
  return request && request.layerId === layerId ? request : null;
}

const SWAP = /^(?:please )?(?:swap|exchange) ([^?？\r\n]{1,32}) (?:and|with) ([^?？\r\n]{1,32}?)[.!]?$/i;
const COPY = /^(?:please )?copy ([^?？\r\n]{1,32}) (?:to|onto) ([^?？\r\n]{1,32}?)[.!]?$/i;
const SELECTED = /^(?:swap|exchange)(?: (?:these|the selected)(?: keys)?| them)?[.!]?$/i;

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

export function keyRemap(text: string, layout: Layout, layerId: string, selection: ChatSelection | null): Remap | null {
  const phrase = text.trim().replace(/[ \t]+/g, " ");
  const request = REMAP.exec(phrase);
  const make = MAKE.exec(phrase)?.[1];
  if (!request && !make) return null;
  const layer = layout.layers.find((candidate) => candidate.id === layerId);
  if (!layer || (selection && (selection.layerId !== layerId || selection.positions.length !== 1))) return null;
  const unique = keysOnLayer(layout, layerId);
  const from = (name: string) => selection && /^(this key|this|it)$/i.test(name) ? selection.positions[0] : unique(name);
  const resolve = (name: string, output: string): Remap | null => {
    const position = from(name);
    if (position == null || (selection && selection.positions[0] !== position)) return null;
    const original = layer.bindings[position];
    const code = namedOutput(output);
    const binding = original && code && changedTap(original, code, layout.firmware);
    if (!binding) return null;
    const before = keyLabel(layout, { layerId, position });
    return { kind: "remap", layerId, from: position, binding, label: "Edit key", detail: `${before} → ${moveAction(binding, layout)} · ${layerName(layout, layerId)}` };
  };
  if (request?.[1] && request[2]) return resolve(request[1], request[2]);
  if (!make) return null;
  const words = make.split(" ");
  let found: Remap | null = null;
  for (let i = 1; i < words.length; i++) {
    const result = resolve(words.slice(0, i).join(" "), words.slice(i).join(" ").replace(/^(?:send|act as) /i, ""));
    if (!result) continue;
    if (found) return null;
    found = result;
  }
  return found;
}

export function keyMove(text: string, layout: Layout, layerId: string, selection: ChatSelection | null): KeyMove | null {
  const request = text.trim().replace(/[ \t]+/g, " ");
  if (selection) {
    if (selection.layerId !== layerId || selection.positions.length !== 2 || !SELECTED.test(request)) return null;
    const [from, to] = selection.positions;
    return from === undefined || to === undefined ? null : moveBetween(layout, layerId, from, to, false);
  }
  const copying = COPY.exec(request);
  const match = copying ?? SWAP.exec(request);
  if (!match?.[1] || !match[2]) return null;
  const pair = moveTargets(layout, layerId, match[1], match[2]);
  return pair && moveBetween(layout, layerId, ...pair, !!copying);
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
