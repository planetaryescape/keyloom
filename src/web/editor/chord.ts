import type { Mod } from "../../layout/schema.ts";

const MODIFIERS: readonly [RegExp, Mod][] = [
  [/^(?:(?:cmd|command|gui|win|super|meta)(?=\s|\+|$)|⌘)/i, "LGUI"],
  [/^(?:(?:ctrl|control)(?=\s|\+|$)|⌃)/i, "LCTL"],
  [/^(?:(?:alt|opt|option)(?=\s|\+|$)|⌥)/i, "LALT"],
  [/^(?:shift(?=\s|\+|$)|⇧)/i, "LSFT"],
];

export function readChord(query: string): { mods: Mod[]; rest: string } {
  const mods: Mod[] = [];
  let rest = query.trim();
  while (rest) {
    const modifier = MODIFIERS.find(([prefix]) => prefix.test(rest));
    if (!modifier) break;
    mods.push(modifier[1]);
    rest = rest.replace(modifier[0], "").replace(/^\s*\+?\s*/, "");
  }
  return { mods, rest };
}
