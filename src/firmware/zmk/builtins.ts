// ZMK's own `&mt` and `&lt` hold-taps, which a keymap uses without defining.
export { ZMK_HOLD_TAP_OPTIONS as BUILTIN_OPTIONS } from "../../layout/firmware-names.ts";

/** Which first parameter each takes: modifiers or a layer. */
export type HoldKind = "mods" | "layer";

export const BUILTIN_PROFILES = new Map<string, HoldKind>([["mt", "mods"], ["lt", "layer"]]);

export const BUILTIN_NAMES: Readonly<Record<string, string>> = { mt: "Mod-Tap", lt: "Layer-Tap" };

/**
 * ZMK's own default for the wait after each macro binding (CONFIG_ZMK_MACRO_DEFAULT_WAIT_MS, 15 at moergo-sc/zmk
 * ce69e85 and ZMK v0.3.0, app/Kconfig). A wait step puts the macro back on it once the pause is over.
 */
export const ZMK_MACRO_DEFAULT_WAIT_MS = 15;
