import type { CSSProperties } from "react";
import type { BoardDefinition, GeometryKey } from "../../boards/schema.ts";
import { boardBounds, keyCenter } from "./geometry.ts";
import { wellSlopes } from "./well-slope.ts";

type Materials = NonNullable<BoardDefinition["display"]>["materials"];

export function keyProfiles(keys: readonly GeometryKey[], display: BoardDefinition["display"]) {
  if (display?.materials || display?.surface === "deck" || display?.surface === "choc") return null;
  const slopes = display?.surface === "wells" ? wellSlopes(keys) : null;
  const bounds = boardBounds(keys);
  return keys.map((key, index) => {
    const shape = display?.keyShapes?.[index];
    if (shape?.outline || shape?.profile === "flat" || shape?.kind === "rotary-encoder" || display?.keycaps?.[index] === "red") return null;
    const center = keyCenter(key, bounds);
    const dx = center.x / bounds.width - 0.32;
    const dy = center.y / bounds.height - 0.25;
    const slope = slopes?.[index] ?? 0;
    return {
      "--slope": slope,
      "--cap-light": Math.max(0, 1 - 1.5 * Math.hypot(dx, dy * 0.56)).toFixed(3),
      "--cap-angle": `${(3 + Math.round(slope * 3)) * 100 / 6}%`,
    };
  });
}

/** Physical colours are board data. Firmware lighting still uses the LED tokens. */
export function materialStyle(materials: Materials): CSSProperties {
  const style: CSSProperties & Record<`--${string}`, string> = {};
  if (materials?.case) {
    style["--case-hi"] = materials.case.light;
    style["--case-lo"] = materials.case.dark;
    style["--case-rim"] = materials.case.light;
  }
  if (materials?.caps) {
    style["--top-hi"] = materials.caps.light;
    style["--top-lo"] = materials.caps.dark;
    style["--skirt-hi"] = materials.caps.light;
    style["--skirt-lo"] = materials.caps.dark;
    style["--legend"] = materials.caps.legend;
    style["--front"] = materials.caps.legend;
    style["--ghost"] = materials.caps.legend;
  }
  if (materials?.ball) {
    style["--ball-hi"] = materials.ball.light;
    style["--ball-lo"] = materials.ball.dark;
  }
  return style;
}
