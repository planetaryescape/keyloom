// The key panel's slots on top of the editor's Draft (16#the-key-panel). The person fills slots
// ("When tapped", "When held") and the kind follows from which are filled (D-086), so nothing
// here asks for a kind. Pure, so the rules are tested without a browser.
import { KEYCODES, keyCodeInfo, type KeyCode, type KeyCodeInfo } from "../../layout/keycodes.ts";
import type { HoldTapProfile, Layout, Mod } from "../../layout/schema.ts";
import { isDance, MODIFIER_KEY, MOD_ORDER, sortMods, switchKind, toggleMod, type Draft, type LayerAction } from "../editor/draft.ts";

const MOD_OF_KEY = new Map<string, Mod>(MOD_ORDER.map((mod) => [MODIFIER_KEY[mod], mod]));

/** The modifier a modifier key (Left Control) stands for; undefined for any other key. */
export const modOfKey = (code: string): Mod | undefined => MOD_OF_KEY.get(code);

/** What a person can put in the tap slot. */
export type TapPick =
  | { t: "key"; code: string }
  | { t: "layer"; action: LayerAction; layerId: string }
  | { t: "macro"; macroId: string }
  /** An existing tap dance, to use on this key too. */
  | { t: "dance"; danceId: string }
  /** Modifiers held for the next key only (D-568). */
  | { t: "oneShot"; mods: Mod[] }
  | { t: "transparent" }
  | { t: "none" };

/** What a person can put in the hold slot: modifiers or a layer, the two holds the model has. */
export type HoldPick = { t: "mods"; mods: Mod[] } | { t: "layer"; layerId: string };

export type TapKind = "key" | "modifier" | "layer" | "macro" | "tapDance" | "transparent" | "none" | "native";

/** The hold slot is filled once the draft is a hold-tap. */
export const hasHold = (draft: Draft): boolean => draft.kind === "holdTap";

/** What the tap slot holds. For a hold-tap that is a key or macro. */
export const tapKind = (draft: Draft): TapKind =>
  draft.kind === "holdTap" ? (draft.macroId !== null && draft.tap.code === null ? "macro" : "key") : draft.kind;

/** The key the tap slot sends, with its modifiers; null when the slot holds something that is not a key. */
export function tapKey(draft: Draft): { code: string | null; mods: Mod[] } | null {
  if (draft.kind === "holdTap") return draft.macroId !== null && draft.tap.code === null ? null : draft.tap;
  if (draft.kind === "key") return draft.key;
  return null;
}

/** The modifiers the toggles under the tap slot show. */
export function tapMods(draft: Draft): Mod[] {
  if (draft.kind === "modifier") return draft.modifier;
  return tapKey(draft)?.mods ?? [];
}

/** Whether the toggles under the tap slot mean anything: a key to send with them, or a modifier to extend. */
export const canToggleTapMods = (draft: Draft): boolean =>
  draft.kind === "modifier" || ((draft.kind === "key" || draft.kind === "holdTap") && tapKey(draft)?.code != null);

export function toggleTapMod(draft: Draft, mod: Mod): Draft {
  if (draft.kind === "modifier") return { ...draft, modifier: toggleMod(draft.modifier, mod) };
  if (draft.kind === "holdTap") return { ...draft, tap: { ...draft.tap, mods: toggleMod(draft.tap.mods, mod) } };
  if (draft.kind === "key") {
    const key = { ...draft.key, mods: toggleMod(draft.key.mods, mod) };
    return { ...draft, key, tap: { ...key } };
  }
  return draft;
}

/** Fills the tap slot. Under a hold, keys and macros fit. */
export function pickTap(draft: Draft, pick: TapPick): Draft {
  if (draft.kind === "holdTap") {
    if (pick.t === "key") return { ...draft, macroId: null, tap: { code: pick.code, mods: draft.tap.mods }, key: { code: pick.code, mods: draft.tap.mods } };
    if (pick.t === "macro") return { ...draft, macroId: pick.macroId, tap: { code: null, mods: [] }, key: { code: null, mods: [] } };
    return draft;
  }
  switch (pick.t) {
    case "key": {
      const mod = modOfKey(pick.code);
      // A lone modifier key is a `modifier` binding, the way both importers read one. Picked from the keys, it is a plain one.
      if (mod !== undefined) return { ...draft, kind: "modifier", modifier: [mod], oneShot: false };
      // Modifiers already on the slot go with the new key: Ctrl, then A, is Ctrl+A.
      const mods = draft.kind === "modifier" ? draft.modifier : draft.kind === "key" ? draft.key.mods : [];
      const key = { code: pick.code, mods: sortMods(mods) };
      return { ...draft, kind: "key", key, tap: { ...key } };
    }
    case "oneShot":
      if (isDance(draft) || draft.kind === "tapDance") return draft;
      return { ...draft, kind: "modifier", modifier: sortMods(pick.mods), oneShot: true };
    case "layer":
      return { ...draft, kind: "layer", layerAction: pick.action, layerId: pick.layerId };
    case "macro":
      return { ...draft, kind: "macro", macroId: pick.macroId };
    // Using a dance replaces the whole draft, which needs the layout: the panel does it.
    case "dance":
      return draft;
    // A blank key has no tap to double, so the dance's other slots go with it.
    case "transparent":
      return { ...draft, kind: "transparent", doubleTap: null, tapThenHold: null };
    case "none":
      return { ...draft, kind: "none", doubleTap: null, tapThenHold: null };
  }
}

/** Whether the tap slot holds modifiers for the next key only (D-568). */
export const isOneShotMod = (draft: Draft): boolean => draft.kind === "modifier" && draft.oneShot === true;

/** Turns the tap slot's modifiers into ones held for the next key only, or back into plain ones. */
export const setOneShot = (draft: Draft, on: boolean): Draft => (draft.kind === "modifier" ? { ...draft, oneShot: on } : draft);

/**
 * A hold fits a key, a lone modifier key, or a macro (which the hold-tap then taps). A one-shot modifier is a firmware key with no
 * hold, as a layer key is.
 */
export const canAddHold = (draft: Draft): boolean =>
  (draft.kind === "key" && draft.key.code !== null) ||
  (draft.kind === "modifier" && draft.modifier.length === 1 && draft.oneShot !== true) ||
  (draft.kind === "macro" && draft.macroId !== null);

/** Opens the hold slot: the tap stays as it is and the hold waits to be picked (16: adding a hold to A keeps A). */
export function addHold(draft: Draft, profileId: string | null): Draft {
  if (!canAddHold(draft)) return draft;
  if (draft.kind === "macro") {
    return { ...switchKind(draft, "holdTap"), tap: { code: null, mods: [] }, holdType: "mods", holdMods: [], profileId };
  }
  const modifier = draft.kind === "modifier" ? draft.modifier[0] : undefined;
  const tap = modifier ? { code: MODIFIER_KEY[modifier], mods: [] } : { ...draft.key };
  return { ...switchKind({ ...draft, key: tap }, "holdTap"), tap, holdType: "mods", holdMods: [], profileId };
}

export function pickHold(draft: Draft, pick: HoldPick): Draft {
  if (draft.kind !== "holdTap") return draft;
  return pick.t === "mods"
    ? { ...draft, holdType: "mods", holdMods: sortMods(pick.mods) }
    : { ...draft, holdType: "layer", holdLayerId: pick.layerId };
}

export function toggleHoldMod(draft: Draft, mod: Mod): Draft {
  return draft.kind === "holdTap" ? { ...draft, holdType: "mods", holdMods: toggleMod(draft.holdMods, mod) } : draft;
}

/** Empties the hold slot; the tap goes back to being a plain key or macro. */
export function clearHold(draft: Draft): Draft {
  if (draft.kind !== "holdTap") return draft;
  return { ...switchKind(draft, tapKind(draft) === "macro" ? "macro" : "key"), holdMods: [], holdType: "mods" };
}

/**
 * The profile a new hold-tap should get: the one the layout made for what this hold is (home-row
 * mods on the home row, layer-tap for a layer hold), else the first. Matched on the id and name,
 * since ids differ by firmware (`home-row-mods`, `hm`).
 */
export function profileFor(layout: Layout, hold: "mods" | "layer", homeRow: boolean): string | null {
  const profiles = layout.holdTapProfiles;
  const text = (profile: HoldTapProfile) => `${profile.id} ${profile.name}`.toLowerCase();
  const matches = (pattern: RegExp) => profiles.find((profile) => pattern.test(text(profile)));
  const wanted =
    hold === "layer"
      ? matches(/layer|\blt\b/)
      : (homeRow ? matches(/home|\bhm\b|hrm/) : undefined) ?? matches(/mod[- ]?tap|\bmt\b/);
  return (wanted ?? profiles[0])?.id ?? null;
}

const CHAR_KEYS: readonly KeyCodeInfo[] = KEYCODES.filter((key) => key.category === "letter" || key.category === "number" || key.category === "punctuation");

/** The key a typed character stands for ("a", "7", ";"), so typing fills the tap slot. */
export function keyForChar(char: string): KeyCodeInfo | undefined {
  if (char === " ") return KEYCODES.find((key) => key.name === "SPACE");
  if (char.length !== 1) return undefined;
  const wanted = char.toLowerCase();
  return CHAR_KEYS.find((key) => key.label.toLowerCase() === wanted);
}

const CARD_KEYS = new Map<string, KeyCode>([
  ["Backspace", "BACKSPACE"], ["Delete", "DELETE"],
  ["ArrowUp", "UP"], ["ArrowDown", "DOWN"], ["ArrowLeft", "LEFT"], ["ArrowRight", "RIGHT"],
]);

export function keyForCard(key: string, cardFocused: boolean): KeyCodeInfo | undefined {
  const named = cardFocused && CARD_KEYS.get(key);
  return named ? keyCodeInfo(named) : keyForChar(key);
}
