import voyager from "../../boards/_designs/voyager.json" with { type: "json" };
import ergodox from "../../boards/_designs/ergodox-ez.json" with { type: "json" };
import charybdis from "../../boards/_designs/charybdis.json" with { type: "json" };
import { BoardDefinitionSchema, GeometrySchema, type GeometryKey } from "./schema.ts";

export const DesignSchema = GeometrySchema.pick({ keys: true }).and(BoardDefinitionSchema.pick({ display: true }).strip().required());

export const qmkDesigns = [
  { name: "ZSA Voyager", search: "Voyager", targets: ["qmk:zsa/voyager"], ...DesignSchema.parse(voyager) },
  { name: "ZSA ErgoDox EZ", search: "ErgoDox EZ", targets: ["base", "glow", "shine"].map(id => "qmk:ergodox_ez/" + id), ...DesignSchema.parse(ergodox) },
  { name: "Charybdis 4×6", search: "Charybdis", targets: ["blackpill", "elitec"].map(id => "qmk:bastardkb/charybdis/4x6/" + id), ...DesignSchema.parse(charybdis) },
] as const;

export function matchingDisplay(candidate: string, keys: readonly GeometryKey[]) {
  const design = qmkDesigns.find(item => item.targets.some(target => target === candidate));
  if (!design || design.keys.length !== keys.length) return undefined;
  const matches = keys.every(({ x, y, w, h, r }, index) => {
    const key = design.keys[index];
    return key?.x === x && key.y === y && key.w === w && key.h === h && key.r === r;
  });
  return matches ? design.display : undefined;
}
