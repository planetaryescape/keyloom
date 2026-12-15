import { bindingLegend } from "../../layout/legend.ts";
import type { Layout } from "../../layout/schema.ts";
import type { KeyEdit } from "./key-move.ts";
import type { keySearch } from "./key-search.ts";

type Search = ReturnType<typeof keySearch>;
type Find = { kind: "find"; positions: number[]; layerId: string; together: boolean };
export type KeyExample = { text: string; action: KeyEdit | Find };

function locate(layout: Layout, layerId: string, search: Search): KeyExample | null {
  const names = layout.firmware === "kanata" ? ["Command + Z", "Left Arrow"] : ["Left Arrow", "Escape", "Mute"];
  for (const name of names) {
    const text = `Where is ${name}?`;
    const result = search(text, layerId, null, true);
    if (result?.kind !== "locate") continue;
    const hit = result.results.find((row) => row.positions.length && (row.via || row.layerId === layerId));
    if (!hit) continue;
    const positions = hit.via ? [hit.via.position, ...hit.positions] : hit.positions;
    if (positions.length <= 2) return { text, action: { kind: "find", positions, layerId, together: !!hit.comboId } };
  }
  return null;
}

function exchange(layout: Layout, layerId: string, search: Search): KeyExample | null {
  const layer = layout.layers.find((candidate) => candidate.id === layerId);
  if (!layer) return null;
  const letters: string[] = [];
  const other: string[] = [];
  for (const binding of layer.bindings) {
    if (binding.kind === "key" && !binding.mods?.length && /^[A-Z]$/.test(binding.code)) letters.push(binding.code);
    else if (binding.kind === "native" || binding.kind === "key") {
      const name = bindingLegend(binding, layout).tap;
      if (name && name.length <= 10) other.push(name);
    }
  }
  const names = [...letters, ...other];
  const [first, second] = names.filter((code) => names.indexOf(code) === names.lastIndexOf(code));
  if (!first || !second) return null;
  const text = `Swap ${first} and ${second}`;
  const action = search(text, layerId, null, false);
  return action?.kind === "key-move" ? { text, action } : null;
}

export function keyExamples(layout: Layout, layerId: string, search: Search, canLocate: boolean): KeyExample[] {
  const samples: KeyExample[] = [];
  const find = canLocate && locate(layout, layerId, search);
  if (find) samples.push(find);
  const swap = exchange(layout, layerId, search);
  if (swap) samples.push(swap);
  for (const text of ["Make F16 send ⌘K", "Change Caps Lock to Escape", "Make Q send ⌘K", "Change Tab to Escape"]) {
    const action = search(text, layerId, null, false);
    if (action?.kind !== "remap") continue;
    samples.push({ text, action });
    break;
  }
  return samples;
}
