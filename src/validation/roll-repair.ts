import { z } from "zod";
import { handOfPosition } from "../boards/mirror.ts";
import type { BoardDefinition } from "../boards/schema.ts";
import type { ChangeOp, Slot } from "../layout/change.ts";
import { deepEqual } from "../layout/equal.ts";
import { labelOf, ZMK_HOLD_TAP_OPTIONS } from "../layout/firmware-names.ts";
import { OPTIONS, sourceText } from "../layout/firmware-options.ts";
import { readKanataProfile } from "../layout/kanata/profiles.ts";
import type { Binding, HoldTapProfile, Layer, Layout } from "../layout/schema.ts";
import { settingsChange } from "../layout/settings-ops.ts";
import { homerowSameHandMods, zmkPressDecides } from "./hold-tap-rules.ts";
import { itemId, type ReviewItem } from "./review-item.ts";
import { evaluate } from "./validate.ts";

type HomeLetter = { slot: Slot; layer: Layer; binding: Extract<Binding, { kind: "holdTap" }>; hand: "left" | "right" };
type RollExample = { layerId: string; first: number; next: number; letters: string };

export type RollRepair = {
  findingId: string;
  scope: "letters" | "layout";
  slots: Slot[];
  ops: ChangeOp[];
  term: number | null;
  example: RollExample | null;
  summary: string;
};

export function rollTradeoff(repair: RollRepair): string {
  if (repair.scope === "layout") return "Chordal hold changes every tap-hold key on every layer. For a one-handed shortcut, wait for the hold before pressing the next key.";
  return repair.term
    ? `For a one-handed shortcut, hold the first key for ${repair.term} ms before pressing the next.`
    : "For a one-handed shortcut, wait for the hold before pressing the next key.";
}

function exampleFor(board: BoardDefinition, layout: Layout, letters: HomeLetter[], profile: HoldTapProfile, thumbs: ReadonlySet<number>): RollExample | null {
  const row = board.rows.home ?? [];
  const triggers = profile.options["hold-trigger-key-positions"];
  const ignoresPositions = profile.firmware === "zmk" && zmkPressDecides(profile) && profile.options["hold-trigger-on-release"] === true;
  const restricted = !ignoresPositions && Array.isArray(triggers) && triggers.length ? new Set(triggers) : null;
  for (const { slot, layer, binding, hand } of letters) {
    const i = row.indexOf(slot.position);
    if (i < 0) continue;
    for (const next of [row[i + 1], row[i - 1]]) {
      if (next === undefined || thumbs.has(next) || handOfPosition(board, next) !== hand) continue;
      if (restricted && !restricted.has(next)) continue;
      const other = layer.bindings[next];
      if (other?.kind !== "key" || other.mods?.length || !/^[A-Z]$/.test(other.code)) continue;
      if (layout.combos.some((c) => (c.layerIds === "all" || c.layerIds.includes(slot.layerId)) && c.positions.includes(slot.position) && c.positions.includes(next))) continue;
      return { layerId: slot.layerId, first: slot.position, next, letters: (binding.tap.code + other.code).toLowerCase() };
    }
  }
  return null;
}

function zmkOptions(board: BoardDefinition, profile: HoldTapProfile, hand: HomeLetter["hand"]) {
  const options = { ...ZMK_HOLD_TAP_OPTIONS.get(profile.id), ...profile.options };
  if (options.bindings !== undefined && options.bindings !== "&kp &kp") return null;
  const flavor = options.flavor ?? "hold-preferred";
  if (flavor !== "hold-preferred" && flavor !== "balanced") return null;
  const opposite = new Set(board.hands[hand === "left" ? "right" : "left"]);
  const allowed = new Set([...opposite, ...(board.rows.thumb ?? [])]);
  const old = options["hold-trigger-key-positions"];
  if (old !== undefined && !Array.isArray(old)) return null;
  const triggers = old?.length ? old.filter((p) => allowed.has(p)) : [...allowed];
  if (!triggers.some((p) => opposite.has(p))) return null;
  options["hold-trigger-key-positions"] = triggers;
  if (flavor === "hold-preferred") delete options["hold-trigger-on-release"];
  return options;
}

function kanataOptions(profile: HoldTapProfile) {
  const read = readKanataProfile(profile);
  if (!read.ok) return null;
  const options = { ...profile.options };
  switch (read.spec.variant) {
    case "tap-hold-press": options.variant = "tap-hold-opposite-hand"; break;
    case "tap-hold-release": options.variant = "tap-hold-opposite-hand-release"; break;
    case "tap-hold": options.variant = "tap-hold-tap-keys"; options["tap-keys"] = "same-hand"; break;
    default: return null;
  }
  return options;
}

function splitProfiles(board: BoardDefinition, layout: Layout, profile: HoldTapProfile, letters: HomeLetter[]) {
  const taken = new Set([...layout.holdTapProfiles, ...layout.macros, ...layout.tapDances].map((p) => labelOf(p.id)));
  for (const part of layout.passthrough) {
    if (part.firmware !== "zmk") continue;
    for (const [name] of part.source.matchAll(/\bkl_roll_\w+/g)) taken.add(name);
  }
  const ops: ChangeOp[] = [];
  const groups = layout.firmware === "kanata" ? ["both"] as const : ["left", "right"] as const;
  for (const hand of groups) {
    const part = letters.filter((letter) => hand === "both" || letter.hand === hand);
    if (!part.length) continue;
    const options = hand === "both" ? kanataOptions(profile) : zmkOptions(board, profile, hand);
    if (!options) return null;
    const base = hand === "both" ? "kl-roll" : `kl-roll-${hand}`;
    let id = base;
    for (let n = 2; taken.has(labelOf(id)); n++) id = `${base}-${n}`;
    const name = hand === "both" ? `${profile.name} (home row)` : `${profile.name} (${hand} hand)`;
    ops.push({ op: "upsertHoldTapProfile", profile: { id, name, firmware: layout.firmware, options } });
    for (const { slot, binding } of part) ops.push({ op: "setBinding", at: slot, binding: { ...binding, profileId: id } });
  }
  return ops;
}

function qmkOps(board: BoardDefinition, layout: Layout) {
  if (layout.passthrough.some((p) => p.firmware === "qmk" && /\b(?:get_chordal_hold|chordal_hold_layout|chordal_hold_handedness)\b/.test(p.source))) return null;
  const spec = OPTIONS.find((o) => o.firmware === "qmk" && o.key === "CHORDAL_HOLD");
  if (!spec || sourceText(spec, layout) !== undefined) return null;
  return settingsChange(layout, board, [{ spec, value: true }])?.ops;
}

const positiveTerm = z.number().int().positive();

function tappingTerm(profile: HoldTapProfile): number | null {
  if (profile.firmware === "kanata") {
    const read = readKanataProfile(profile);
    return read.ok ? read.spec.holdMs : null;
  }
  if (profile.firmware !== "zmk") return null;
  const value = profile.options["tapping-term-ms"] ?? ZMK_HOLD_TAP_OPTIONS.get(profile.id)?.["tapping-term-ms"];
  return positiveTerm.safeParse(value).data ?? null;
}

function matchingRoll(board: BoardDefinition, layout: Layout, item: ReviewItem) {
  if (item.source !== "check" || item.code !== "homerow_same_hand_mods" || item.kind !== "hint" || item.dismissedAt !== null) return null;
  const slots = homerowSameHandMods(board, layout).find((issue) => issue.slots &&
    item.id === itemId({ source: "check", code: issue.code, layers: [], keys: issue.slots }))?.slots;
  if (!slots?.length || !deepEqual(slots, item.keys)) return null;
  const layers = new Map(layout.layers.map((layer) => [layer.id, layer]));
  const thumbs = new Set(board.rows.thumb);
  const letters: HomeLetter[] = [];
  for (const slot of slots) {
    const layer = layers.get(slot.layerId);
    const binding = layer?.bindings[slot.position];
    const hand = handOfPosition(board, slot.position);
    if (!layer || binding?.kind !== "holdTap" || !hand || binding.tap.mods?.length || binding.tap.macroId || thumbs.has(slot.position)) return null;
    letters.push({ binding, layer, slot, hand });
  }
  const profile = layout.holdTapProfiles.find((p) => p.id === letters[0]?.binding.profileId);
  if (!profile || profile.firmware !== layout.firmware || board.firmware !== layout.firmware) return null;
  return { slots, profile, letters, thumbs };
}

export function rollExample(board: BoardDefinition, layout: Layout, item: ReviewItem): RollExample | null {
  const match = matchingRoll(board, layout, item);
  return match && exampleFor(board, layout, match.letters, match.profile, match.thumbs);
}

export function rollRepair(board: BoardDefinition, layout: Layout, item: ReviewItem): RollRepair | null {
  const match = matchingRoll(board, layout, item);
  if (!match) return null;
  const { slots, profile, letters, thumbs } = match;
  const global = layout.firmware === "qmk";
  const ops = global ? qmkOps(board, layout) : splitProfiles(board, layout, profile, letters);
  if (!ops?.length) return null;
  const { result, after } = evaluate(board, layout, ops);
  if (!result.ok || !after || result.diff.displaced.length || result.diff.dropped.length) return null;
  const affected = [...result.diff.changed, ...result.diff.retuned];
  if (!affected.length || (!global && !deepEqual(affected, slots))) return null;
  if (homerowSameHandMods(board, after).some((i) => i.slots?.some((s) => slots.some((t) => s.layerId === t.layerId && s.position === t.position)))) return null;
  return {
    findingId: item.id, slots: affected, ops, scope: global ? "layout" : "letters", term: tappingTerm(profile),
    example: exampleFor(board, layout, letters, profile, thumbs),
    summary: global ? "Turn on chordal hold for this layout" : `Keep quick rolls as taps on ${slots.length} home-row ${slots.length === 1 ? "letter" : "letters"}`,
  };
}
