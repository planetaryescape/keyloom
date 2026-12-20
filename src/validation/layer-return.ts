import { z } from "zod";
import { ZMK_HOLD_TAP_OPTIONS } from "../layout/firmware-names.ts";
import type { Binding, Layout } from "../layout/schema.ts";
import { resolveBinding } from "./reachability.ts";

export type LayerReturn = {
  baseId: string;
  viaId: string;
  hold: number;
  tap: number;
  waitMs: number;
};

const tappingTerm = z.number().int().positive().max(65535);

function layerTapDelay(layout: Layout) {
  const profiles = layout.holdTapProfiles.filter((p) => p.id === "lt");
  const profile = profiles[0];
  const defaults = ZMK_HOLD_TAP_OPTIONS.get("lt");
  if (!defaults || profiles.length !== 1 || profile?.firmware !== "zmk") return;
  if (Object.entries(profile.options).some(([key, value]) => key !== "tapping-term-ms" && defaults[key] !== value)) return;
  const waitMs = profile.options["tapping-term-ms"] ?? defaults["tapping-term-ms"];
  return tappingTerm.safeParse(waitMs).data;
}

function heldLayer(binding: Binding, waitMs: number | undefined) {
  if (binding.kind === "layer" && binding.action === "momentary") return { viaId: binding.layerId, waitMs: 0 };
  if (waitMs === undefined || binding.kind !== "holdTap" || !("layerId" in binding.hold) || binding.profileId !== "lt" || binding.tap.macroId || binding.tap.mods?.length) return;
  return { viaId: binding.hold.layerId, waitMs };
}

function comboPositions(layout: Layout) {
  const positions = new Set(layout.combos.flatMap((combo) => combo.positions));
  for (const { firmware, anchor, source } of layout.passthrough) {
    if (firmware !== "zmk") continue;
    if (/^top:(?:lt|mo|to|trans)$/.test(anchor) || /conditional-layers|\/delete-|&(?:lt|mo|to|trans)\s*\{|#\s*(?:define|undef)\s+(?:mo|to|lt|trans)\b/.test(source)) return;
    if (/#\s*include/.test(source) && !/^\s*#include\s+<dt-bindings\/zmk\/[\w-]+\.h>\s*$/.test(source)) return;
    if (anchor.startsWith("combo:")) {
      const matches = [...source.matchAll(/\bkey-positions\s*=\s*<([^>]*)>/g)];
      const cells = matches[0]?.[1]?.trim().split(/\s+/);
      if (matches.length !== 1 || !cells || cells.length < 2 || cells.some((s) => !/^(0|[1-9]\d*)$/.test(s))) return;
      for (const cell of cells) positions.add(Number(cell));
    } else if (/\bkey-positions\b|zmk,combos/.test(source)) return;
  }
  return positions;
}

export function layerReturn(layout: Layout, layerId: string): LayerReturn | undefined {
  const base = layout.layers[0];
  if (layout.firmware !== "zmk" || !base || layout.conditionalLayers.length) return;
  const indices = new Map(layout.layers.map((layer, index) => [layer.id, index]));
  const from = indices.get(layerId);
  if (from === undefined || from < 1 || indices.size !== layout.layers.length) return;
  const target = layout.layers[from];
  const combos = comboPositions(layout);
  if (!target || !combos) return;
  const waitMs = layerTapDelay(layout);
  for (const [hold, binding] of base.bindings.entries()) {
    if (combos.has(hold) || target.bindings[hold]?.kind !== "transparent") continue;
    const held = heldLayer(binding, waitMs);
    if (!held || held.viaId === layerId) continue;
    const via = indices.get(held.viaId);
    if (via === undefined || via < 1) continue;
    const helper = layout.layers[via];
    if (!helper) continue;
    for (const [tap, physical] of base.bindings.entries()) {
      if (tap === hold || physical.kind !== "key" || physical.mods?.length || !/^(?:[A-Z]|N\d)$/.test(physical.code)) continue;
      if (from > via && target.bindings[tap]?.kind !== "transparent") continue;
      const back = helper.bindings[tap];
      if (back?.kind !== "layer" || back.action !== "to" || back.layerId !== base.id) continue;
      const effective = resolveBinding(layout, Math.max(from, via), tap, (id) => id === layerId || id === held.viaId);
      if (effective === back) return { baseId: base.id, hold, tap, ...held };
    }
  }
  return undefined;
}
