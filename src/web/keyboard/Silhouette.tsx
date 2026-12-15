import { Keyboard as KeyboardIcon } from "lucide-react";
import { memo, useMemo } from "react";
import type { BoardDefinition, GeometryKey } from "../../boards/schema.ts";
import { applyDisplayRotation, boardBounds, keyCenter } from "./geometry.ts";
import "./silhouette.css";

export const Silhouette = memo(function Silhouette({ keys, display, width = 30, height = 14, pointAt, marked }: { keys: readonly GeometryKey[]; display?: BoardDefinition["display"]; width?: number; height?: number; pointAt?: number | undefined; marked?: readonly number[] | undefined }) {
  const rotated = useMemo(() => {
    if (!display) return keys;
    try {
      return applyDisplayRotation(keys, display);
    } catch {
      return keys;
    }
  }, [keys, display]);
  if (rotated.length === 0) return <KeyboardIcon size={16} aria-hidden="true" />;
  const b = boardBounds(rotated);
  const target = pointAt === undefined ? undefined : rotated[pointAt];
  const point = target && keyCenter(target, b);
  const pad = point ? 0.65 : 0.15;
  return (
    <svg className="silhouette" data-point={point ? pointAt : marked?.join(" ")} viewBox={`${b.minX - pad} ${b.minY - pad} ${b.width + 2 * pad} ${b.height + 2 * pad}`} width={width} height={height} aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      {rotated.map((key, i) => (
        <rect key={i} data-marked={marked?.includes(i) || undefined} x={key.x + 0.1} y={key.y + 0.1} width={key.w - 0.2} height={key.h - 0.2} rx={0.2} transform={key.r === 0 ? undefined : `rotate(${key.r} ${key.rx} ${key.ry})`} />
      ))}
      {point && <circle cx={b.minX + point.x} cy={b.minY + point.y} r={0.83} />}
    </svg>
  );
});
