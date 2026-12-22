// "Same behaviour, this key's own letter": the shared half of mirroring (mirror.ts) and repeating
// an edit on a selection (repeat.ts). A key's own tap is what it types now; only the hold around it
// changes, because a tap is the key's identity and a hold is the behaviour BK wants to copy.
import { isKeyCode, keyCodeInfo, type KeyCode } from "./keycodes.ts";
import type { Binding, HoldAction, TapAction } from "./schema.ts";

/** What copying a behaviour onto a key came to: the new binding, nothing to do, or why the key can't take it. */
export type Rewrapped = { binding: Binding } | { unchanged: true } | { skip: string };

export function ownTap(binding: Binding): TapAction | null {
  if (binding.kind === "key") return { code: binding.code, ...(binding.mods ? { mods: binding.mods } : {}) };
  if (binding.kind === "macro") return { code: "", macroId: binding.macroId };
  if (binding.kind === "holdTap") return binding.tap;
  return null;
}

export const tapOnly = (tap: TapAction): Binding =>
  tap.macroId ? { kind: "macro", macroId: tap.macroId } : { kind: "key", code: tap.code, ...(tap.mods ? { mods: tap.mods } : {}) };

export function simpleTap(binding: Binding | undefined): KeyCode | null {
  if (!binding || (binding.kind !== "key" && binding.kind !== "holdTap")) return null;
  const tap = binding.kind === "holdTap" ? binding.tap : binding;
  if (tap.mods || !isKeyCode(tap.code) || keyCodeInfo(tap.code).category === "modifier") return null;
  return tap.code;
}

function withTap(binding: Binding, code: KeyCode): Binding {
  return binding.kind === "holdTap" ? { ...binding, tap: { code } } : { kind: "key", code };
}

export function swapTaps(a: Binding, b: Binding) {
  const from = simpleTap(a);
  const to = simpleTap(b);
  if (!from || !to) return null;
  return { from, to, first: withTap(a, to), second: withTap(b, from) };
}

export const NO_TAP = "it has no key of its own to keep as the tap";

export function holdCopyLimit(binding: Binding | undefined) {
  if (binding?.kind === "tapDance") return "Open the tap dance to edit its hold separately.";
  if (binding?.kind === "native") return "Keyloom can’t copy a hold to or from this custom action.";
  return null;
}

export function copyHold(source: Binding, destination: Binding): Binding | { skip: string } {
  const limit = holdCopyLimit(source) ?? holdCopyLimit(destination);
  if (limit) return { skip: limit };
  if (source.kind !== "holdTap") return { skip: "The source key needs a hold action." };
  const result = withHold(destination, source.hold, source.profileId);
  return "skip" in result ? { skip: "The destination needs a tap to keep." } : result;
}

/** Puts `hold` around the target's own tap. */
export function withHold(target: Binding, hold: HoldAction, profileId: string): Binding | { skip: string } {
  const tap = ownTap(target);
  if (tap === null) return { skip: NO_TAP };
  return { kind: "holdTap", tap, hold, profileId };
}

/** Takes the hold off the target and keeps the key it taps. */
export function withoutHold(target: Binding): Binding | { skip: string } {
  const tap = ownTap(target);
  if (tap === null) return { skip: NO_TAP };
  return tapOnly(tap);
}
