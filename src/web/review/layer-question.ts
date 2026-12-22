import { keyPlace } from "../../boards/key-names.ts";
import type { BoardDefinition, Geometry } from "../../boards/schema.ts";
import type { Layout } from "../../layout/schema.ts";
import { layerReturn } from "../../validation/layer-return.ts";
import type { ReviewItem } from "../../validation/review-item.ts";
import type { Command } from "../chat/commands.ts";
import { keyLabel, layerName } from "../chat/proposal-facts.ts";

const question = /^(?:(?:how (?:do|can) i |please )?(?:(?:get back|return)(?: to (.+?))? from|leave|exit|turn off|get (?:me )?out of)|(?:im|i am) stuck (?:on|in)) (.+)$/;
const named = (name: string) => name.toLowerCase().replaceAll("_", " ").replace(/\s+/g, " ").trim()
  .replace(/^the /, "").replace(/^layer /, "").replace(/ layer$/, "");

export function layerAnswer(text: string, layout: Layout, board: BoardDefinition, geometry: Geometry, items: readonly ReviewItem[]): Command | null {
  const request = question.exec(text.toLowerCase().trim().replace(/[’']/g, "").replace(/\s+/g, " ").replace(/[.!?？]+$/, ""));
  if (!request?.[2]) return null;
  const first = layout.layers[0];
  const from = named(request[2]);
  const matches = layout.layers.filter((layer) => named(layer.name) === from);
  const target = matches[0];
  if (!first || !target || !from || matches.length !== 1) return null;
  if (request[1] && named(request[1]) !== named(first.name)) return null;
  const item = items.find((finding) => finding.source === "check" && finding.code === "layer_trap" &&
    finding.dismissedAt === null && finding.layers[0] === target.id);
  if (!item) return null;
  const route = layerReturn(layout, target.id);
  if (!route) return null;
  const cap = (position: number) => keyLabel(layout, { layerId: route.baseId, position });
  const wait = route.waitMs ? ` for over ${route.waitMs} ms` : "";
  return {
    kind: "review",
    guide: { ...route, findingId: item.id, layerId: target.id },
    label: `Back to ${layerName(layout, first.id)} from ${layerName(layout, target.id)}`,
    detail: `With only these layers active, hold ${cap(route.hold)} (${keyPlace(board, route.hold, geometry)})${wait}. Tap ${cap(route.tap)}, then let go.`,
  };
}
