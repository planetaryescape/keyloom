import type { ChatSelection } from "../../api/http.ts";
import type { BoardDefinition } from "../../boards/schema.ts";
import type { Layout } from "../../layout/schema.ts";
import { matchingKeys } from "../editor/move-targets.ts";
import { keyRequest, namedKeys, type KeyEdit, type KeyQuestion } from "./key-move.ts";
import { locateRequest, type Locations } from "./locate.ts";
import { layerName } from "./proposal-facts.ts";

export type LayerChoice = {
  kind: "choose-layer";
  layerId: string;
  question: string;
  options: (KeyEdit | KeyQuestion)[];
};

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
    if (request || selection || !otherLayers) return request;
    const locations = locateRequest(text, layout, layerId, board);
    if (locations) return locations;
    const edit = namedKeys(text);
    if (!edit) return null;
    const missing = edit.names.filter((name) => lookup(layout, layerId)(name).length === 0);
    if (!missing.length && edit.action === "copy hold") {
      return { kind: "no-match", message: "Choose a key with a hold and a key with a different hold or just a tap." };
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
