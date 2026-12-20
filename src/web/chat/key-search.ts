import type { ChatSelection } from "../../api/http.ts";
import type { BoardDefinition } from "../../boards/schema.ts";
import { holdCopyLimit } from "../../layout/rewrap.ts";
import type { Layout } from "../../layout/schema.ts";
import { matchingKeys } from "../editor/move-targets.ts";
import { heldAction, keyRequest, namedKeys, requestsSelectedHold, type KeyEdit, type KeyQuestion } from "./key-move.ts";
import { locateRequest, type Locations } from "./locate.ts";
import { layerName } from "./proposal-facts.ts";

export type LayerChoice = {
  kind: "choose-layer";
  layerId: string;
  question: string;
  options: (KeyEdit | KeyQuestion)[];
};

function unavailableHold(layout: Layout, layerId: string, positions: readonly number[], names?: string[]) {
  const [from, to] = positions;
  const keys = layout.layers.find((l) => l.id === layerId)?.bindings;
  if (!keys || positions.length !== 2 || from === undefined || to === undefined || from === to) return "Pick two keys, including one with a hold.";
  const a = keys[from];
  const b = keys[to];
  const limit = holdCopyLimit(a) ?? holdCopyLimit(b);
  if (limit) return limit;
  if (!names) {
    if (a?.kind === "holdTap" && b?.kind === "holdTap") return "These keys already share a hold and timing.";
    if (a?.kind !== "holdTap" && b?.kind !== "holdTap") return "Neither selected key has a hold to copy.";
    return "Choose a second key with a tap to keep.";
  }
  if (a?.kind !== "holdTap") {
    const other = b?.kind === "holdTap" ? ` Hold ${names[1]} for ${heldAction(b, layout)}.` : "";
    return `${names[0]} has no hold to copy.${other}`;
  }
  if (b?.kind === "holdTap") return `${names[1]} already has the same hold and timing as ${names[0]}.`;
  return `${names[1]} has no tap to keep. Choose a key that types something.`;
}

export function keySearch(layout: Layout, board?: BoardDefinition) {
  const layers = new Map<string, ReturnType<typeof matchingKeys>>();
  const lookup: typeof matchingKeys = (document, id) => {
    const cached = layers.get(id);
    if (cached) return cached;
    const index = matchingKeys(document, id);
    layers.set(id, index);
    return index;
  };
  return (text: string, layerId: string, selection: ChatSelection | null, otherLayers: boolean): KeyEdit | KeyQuestion | LayerChoice | Locations | { kind: "no-match"; message: string } | null => {
    const request = keyRequest(text, layout, layerId, selection, lookup);
    if (request || !otherLayers) return request;
    if (selection) {
      if (selection.layerId !== layerId || !requestsSelectedHold(text)) return null;
      return { kind: "no-match", message: unavailableHold(layout, layerId, selection.positions) };
    }
    const locations = locateRequest(text, layout, layerId, board);
    if (locations) return locations;
    const edit = namedKeys(text);
    if (!edit) return null;
    const missing = edit.names.filter((name) => lookup(layout, layerId)(name).length === 0);
    if (!missing.length && edit.action === "copy hold") {
      const positions = edit.names.flatMap(lookup(layout, layerId));
      return { kind: "no-match", message: unavailableHold(layout, layerId, positions, edit.names) };
    }
    if (!missing.length) return edit.action === "tap swap"
      ? { kind: "no-match", message: "Choose two different taps that each send one key without modifiers." }
      : null;
    const options: LayerChoice["options"] = [];
    for (const layer of layout.layers) {
      if (layer.id === layerId) continue;
      const result = keyRequest(text, layout, layer.id, null, lookup);
      if (result) options.push(result);
    }
    if (options.length) return { kind: "choose-layer", layerId, question: edit.action === "copy hold" ? "Choose a layer to copy the hold" : `Choose a layer for this ${edit.action}`, options };
    const help = edit.output ? `Pick a key and type “Make this key ${edit.output}”.` : `Pick two keys and type “${edit.action === "tap swap" ? "swap taps" : edit.action}”.`;
    return { kind: "no-match", message: `No match for ${missing.join(" or ")} on ${layerName(layout, layerId)}. ${help}` };
  };
}
