import { memo, useEffect, useState, type CSSProperties } from "react";
import type { CasePart } from "./case-shape.ts";

interface Props {
  light: string | null;
  viewBox: string;
  unit: number;
  parts: readonly CasePart[];
}

export const Underglow = memo(function Underglow({ light, viewBox, unit, parts }: Props) {
  const [shown, setShown] = useState<{ a: string | null; b: string | null; front: "a" | "b" }>({ a: light, b: null, front: "a" });
  useEffect(() => {
    setShown((current) => {
      if (current[current.front] === light) return current;
      return current.front === "a" ? { a: current.a, b: light, front: "b" } : { a: light, b: current.b, front: "a" };
    });
  }, [light]);

  const outline = parts.filter(({ kind }) => kind === "body" || kind === "module" || kind === "deck" || kind === "plate");
  const draw = (face: "a" | "b") => {
    const colour = shown[face];
    return (
      <span className="keyboard-glow" aria-hidden="true" data-on={shown.front === face && colour !== null} style={{ "--glow-colour": colour ?? "transparent" } as CSSProperties}>
        {colour !== null && outline.length > 0 ? (
          <svg className="case-glow" viewBox={viewBox} style={{ filter: `blur(${Math.min(30, unit * 0.46)}px)` }}>
            {outline.map(({ hand, d }, index) => <path key={index} d={d} data-hand={hand ?? undefined} transform="translate(0 0.36)" />)}
          </svg>
        ) : null}
      </span>
    );
  };
  return <>{draw("a")}{draw("b")}</>;
});
