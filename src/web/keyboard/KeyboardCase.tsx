import { memo, useId, type CSSProperties } from "react";
import type { BoardDefinition, GeometryKey } from "../../boards/schema.ts";
import type { Bounds, Point } from "./geometry.ts";
import type { CasePart } from "./case-shape.ts";
import { CaseFinish } from "./CaseFinish.tsx";
import { RIPPLE_MS_PER_UNIT } from "./useRipple.ts";

interface Props {
  parts: readonly CasePart[];
  viewBox: string;
  display: BoardDefinition["display"];
  canvas: Bounds;
  keys: readonly GeometryKey[];
  hands: { left: readonly number[]; right: readonly number[] };
  light: string | null;
  rippleOrigin: Point | null;
}

export const KeyboardCase = memo(function KeyboardCase({ parts, viewBox, display, canvas, keys, hands, light, rippleOrigin }: Props) {
  const caseId = useId().replace(/:/g, "");
  const generatedBody = (display?.case?.length ?? 0) === 0 && parts.some((part) => part.kind === "body");
  const physicalMaterials = display?.materials !== undefined;
  const parts2 = parts.some((part) => part.hand !== null);
  return (
    <svg className="keyboard-case" aria-hidden="true" viewBox={viewBox} data-surface={display?.surface ?? "slab"}>
      {generatedBody || physicalMaterials ? <defs><linearGradient id={`${caseId}-body`} x1="0" y1="0" x2={physicalMaterials ? "0.65" : "0.2"} y2="1"><stop offset="0" className="case-top-hi" /><stop offset="1" className="case-top-lo" /></linearGradient><pattern id={`${caseId}-grain`} width={0.035} height={0.035} patternUnits="userSpaceOnUse"><path d="M0,0.0175 H0.035" stroke="#603600" strokeOpacity="0.08" strokeWidth={0.007} /></pattern></defs> : null}
      {/* Shared materials (D-674): every board's case is lit from above with a bright top edge, a display cover is glass, and a leg or
          knob is turned metal. Bounding-box gradients, so one set lights any part of any board. */}
      <defs>
        <CaseFinish id={caseId} />
        <linearGradient id={`${caseId}-lit`} x1="0.28" y1="0" x2="0.58" y2="1"><stop offset="0" className="mat-lit-hi" /><stop offset="0.58" className="mat-lit-mid" /><stop offset="1" className="mat-lit-lo" /></linearGradient>
        {parts.some((part) => part.kind === "inset") ? (
          <linearGradient id={`${caseId}-inset`} x2="0.65" y2="1">
            <stop className="mat-inset-hi" />
            <stop offset="1" className="mat-inset-lo" />
          </linearGradient>
        ) : null}
        <linearGradient id={`${caseId}-alu`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="mat-alu-hi" /><stop offset="1" className="mat-alu-lo" /></linearGradient>
        <linearGradient id={`${caseId}-rim`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="mat-rim-hi" /><stop offset="0.45" className="mat-rim-lo" /></linearGradient>
        <linearGradient id={`${caseId}-screen`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="mat-screen-hi" /><stop offset="1" className="mat-screen-lo" /></linearGradient>
        <linearGradient id={`${caseId}-glass`} x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0.28" stopColor="white" stopOpacity="0" />
          <stop offset="0.4" stopColor="white" stopOpacity="0.13" />
          <stop offset="0.5" stopColor="white" stopOpacity="0.04" />
          <stop offset="0.56" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${caseId}-bolt-left`} href={`#${caseId}-knob`} x1="0.3" y1="0.24" x2="0.7" y2="0.76" />
        <linearGradient id={`${caseId}-bolt-right`} href={`#${caseId}-knob`} x1="0.7" y1="0.24" x2="0.3" y2="0.76" />
        <linearGradient id={`${caseId}-leg`}>
          <stop className="mat-metal-edge" />
          <stop offset="0.19" className="mat-metal-hi" />
          <stop offset="0.43" className="mat-metal-mid" />
          <stop offset="0.76" className="mat-metal-lo" />
          <stop offset="0.86" className="mat-metal-mid" />
          <stop offset="1" className="mat-metal-edge" />
        </linearGradient>
        <linearGradient id={`${caseId}-hinge`} x2="0" y2="1">
          <stop className="mat-metal-hi" />
          <stop offset="0.26" className="mat-metal-mid" />
          <stop offset="0.71" className="mat-metal-lo" />
          <stop offset="1" className="mat-metal-mid" />
        </linearGradient>
        <radialGradient id={`${caseId}-foot`} cx="25%" cy="16%" r="87%">
          <stop className="mat-rubber-hi" />
          <stop offset="0.74" className="mat-rubber-lo" />
          <stop offset="1" className="mat-rubber-edge" />
        </radialGradient>
        <linearGradient id={`${caseId}-knob`} x2="0" y2="1">
          <stop className="mat-knob-lo" />
          <stop offset="0.24" className="mat-knob-hi" />
          <stop offset="0.63" className="mat-knob-lo" />
          <stop offset="0.85" className="mat-knob-hi" />
          <stop offset="1" className="mat-knob-lo" />
        </linearGradient>
      </defs>
      {parts.some((part) => part.kind === "grille" || part.kind === "ball") ? (
        <defs>
          {/* A speaker grille's holes, as a pattern in key units: drawn one by one they would be a thousand paths. */}
          <pattern id={`${caseId}-grille`} width={0.09} height={0.09} patternUnits="userSpaceOnUse">
            <circle className="case-grille-hole" cx={0.045} cy={0.045} r={0.022} />
          </pattern>
          {/* A trackball's shading, in the ball's own box so one gradient lights any size of ball from the same side. */}
          <radialGradient id={`${caseId}-ball`} cx="0.36" cy={physicalMaterials ? "0.28" : "0.3"} r={physicalMaterials ? "0.73" : "0.75"} fx={physicalMaterials ? "0.3" : "0.32"} fy={physicalMaterials ? "0.24" : "0.26"}>
            <stop offset="0" className="case-ball-hi" />
            {physicalMaterials ? <stop offset="0.46" stopColor="var(--ball-lo)" /> : null}
            {physicalMaterials ? <stop offset="0.8" stopColor="#080b69" /> : null}
            <stop offset="1" className="case-ball-lo" />
          </radialGradient>
          <radialGradient id={`${caseId}-reflection`} cx="0.3" cy="0.22" r="0.7">
            <stop offset="0" stopColor="white" stopOpacity="0.88" />
            <stop offset="0.045" stopColor="white" stopOpacity="0.8" />
            <stop offset="0.1" stopColor="#b5e4ff" stopOpacity="0.25" />
            <stop offset="0.3" stopColor="#8ecbff" stopOpacity="0.13" />
            <stop offset="0.6" stopColor="white" stopOpacity="0" />
          </radialGradient>
        </defs>
      ) : null}
      {parts.map((part, i) =>
        (generatedBody && part.kind === "body") || (physicalMaterials && (part.kind === "body" || part.kind === "module")) ? (
          <g key={i} data-hand={part.hand ?? undefined}>
            <path className="case-edge" d={part.d} transform="translate(0 0.12)" />
            <path className="case-body" d={part.d} style={{ fill: `url(#${caseId}-body)` }} />
            {physicalMaterials ? <path d={part.d} fill={`url(#${caseId}-grain)`} /> : null}
          </g>
        ) : part.kind === "ball" ? (
          <g key={i} data-hand={part.hand ?? undefined}>
            <path className="case-ball-socket" d={part.d} />
            <path className="case-ball" d={part.d} style={{ fill: `url(#${caseId}-ball)` }} />
            {physicalMaterials ? <path d={part.d} fill={`url(#${caseId}-reflection)`} /> : null}
            <path className="case-ball-rim" d={part.d} />
          </g>
        ) : part.kind === "body" || part.kind === "module" || part.kind === "plate" || part.kind === "deck" ? (
          // A drawn case piece: its sidewall below, the top lit from above, and a bright edge where the light catches it (D-674).
          <g key={i} data-hand={part.hand ?? undefined}>
            <path className="case-side" d={part.d} transform={`translate(0 ${part.kind === "deck" ? 0.1 : display?.surface === "wells" ? 0.15 : 0.13})`} style={{ fill: `url(#${caseId}-edge)` }} />
            <path className={`case-${part.kind}`} d={part.d} style={{ fill: `url(#${caseId}-${part.kind === "deck" ? "alu" : "lit"})` }} />
            {part.kind === "plate" ? null : <path className="case-bevel" d={part.d} stroke={`url(#${caseId}-bevel)`} />}
            <path className="case-rimlight" d={part.d} style={{ stroke: `url(#${caseId}-rim)` }} />
          </g>
        ) : part.kind === "screen" ? (
          <g key={i} data-hand={part.hand ?? undefined}>
            <path className="case-screen" d={part.d} style={{ fill: `url(#${caseId}-screen)` }} />
            <path className="case-glass" d={part.d} style={{ fill: `url(#${caseId}-glass)` }} />
          </g>
        ) : (
          <path key={i} className={`case-${part.kind}`} d={part.d} data-hand={part.hand ?? undefined} style={part.kind === "bolt" ? { fill: `url(#${caseId}-bolt-${part.hand ?? "left"})` } : ["grille", "leg", "hinge", "foot", "knob", "inset"].includes(part.kind) ? { fill: `url(#${caseId}-${part.kind})` } : undefined} />
        ),
      )}
      {(display?.statusLeds ?? []).map((led, i) => {
        // The LEDs change with the ripple, at the delay a key in their place would have.
        const delay = rippleOrigin === null ? 0 : Math.hypot(led.x - canvas.minX - rippleOrigin.x, led.y - canvas.minY - rippleOrigin.y) * RIPPLE_MS_PER_UNIT;
        const ledHand = parts2 ? statusLedHand(led.x, keys, hands) : null;
        return <circle key={`led-${i}`} data-hand={ledHand ?? undefined} className="case-led" data-lit={light !== null} cx={led.x} cy={led.y} r={0.055} style={{ "--led-colour": light ?? "transparent", "--ripple": `${Math.round(delay)}ms` } as CSSProperties} />;
      })}
    </svg>
  );
});

// A status LED belongs to the hand whose keys it sits over, so it parts with that half.
function statusLedHand(x: number, keys: readonly GeometryKey[], hands: { left: readonly number[]; right: readonly number[] }): "left" | "right" | null {
  const xs = (positions: readonly number[]) => positions.flatMap((p) => (keys[p] === undefined ? [] : [(keys[p] as GeometryKey).x]));
  const leftMax = Math.max(...xs(hands.left), Number.NEGATIVE_INFINITY);
  const rightMin = Math.min(...xs(hands.right), Number.POSITIVE_INFINITY);
  if (!Number.isFinite(leftMax) || !Number.isFinite(rightMin)) return null;
  return x <= (leftMax + rightMin + 1) / 2 ? "left" : "right";
}
