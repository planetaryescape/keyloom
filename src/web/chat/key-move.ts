import type { ChatSelection } from "../../api/http.ts";
import type { Layout } from "../../layout/schema.ts";
import { sameBinding } from "../editor/draft.ts";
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

const SWAP = /^(?:please )?(?:swap|exchange) ([a-z0-9]+) (?:and|with) ([a-z0-9]+)[.!]?$/i;
const COPY = /^(?:please )?copy ([a-z0-9]+) (?:to|onto) ([a-z0-9]+)[.!]?$/i;
const SELECTED = /^(?:swap|exchange)(?: (?:these|the selected)(?: keys)?| them)?[.!]?$/i;

export function keyMove(text: string, layout: Layout, layerId: string, selection: ChatSelection | null): KeyMove | null {
  const request = text.trim().replace(/[ \t]+/g, " ");
  const layer = layout.layers.find((candidate) => candidate.id === layerId);
  if (!layer) return null;
  const label = (position: number) => keyLabel(layout, { layerId, position });
  let from: number | undefined;
  let to: number | undefined;
  const copying = COPY.exec(request);
  if (selection) {
    if (selection.layerId !== layerId || selection.positions.length !== 2 || !SELECTED.test(request)) return null;
    [from, to] = selection.positions;
  } else {
    const match = SWAP.exec(request) ?? copying;
    if (!match?.[1] || !match[2]) return null;
    const caps = layer.bindings.map((_, position) => label(position).toLowerCase());
    const unique = (name: string) => {
      const i = caps.indexOf(name);
      return i >= 0 && name !== "empty" && caps.lastIndexOf(name) === i ? i : undefined;
    };
    from = unique(match[1].toLowerCase());
    to = unique(match[2].toLowerCase());
  }
  return from === undefined || to === undefined ? null : moveBetween(layout, layerId, from, to, !!copying);
}

export function moveBetween(layout: Layout, layerId: string, from: number, to: number, copy: boolean): KeyMove | null {
  const layer = layout.layers.find((candidate) => candidate.id === layerId);
  if (!layer || from === to) return null;
  const label = (position: number) => keyLabel(layout, { layerId, position });
  const a = layer.bindings[from];
  const b = layer.bindings[to];
  if (!a || !b || sameBinding(a, b)) return null;
  return {
    kind: "key-move", layerId, from, to, copy,
    label: copy ? "Preview copy" : "Preview swap",
    detail: `${label(from)} ${copy ? "→" : "⇄"} ${label(to)} · ${layerName(layout, layerId)}`,
  };
}
