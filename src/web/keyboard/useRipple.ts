import { useEffect, useMemo, useState } from "react";
import type { GeometryKey } from "../../boards/schema.ts";
import type { KeyDescription } from "../../layout/describe.ts";
import type { Legend } from "../../layout/legend.ts";
import { useMediaQuery } from "../shell/useMediaQuery.ts";
import { keyCenter, type Bounds, type Point } from "./geometry.ts";

export const RIPPLE_MS_PER_UNIT = 18;
const RIPPLE_TAIL_MS = 350;
type Print = Pick<Legend, "tap" | "hold" | "double" | "tapHold">;

interface Ripple {
  origin: Point;
  delays: number[];
  prints: (Print | null)[];
  leds: ReadonlyMap<number, string> | undefined;
}

const samePrint = (a: Print, b: Print | null) => b !== null && a.tap === b.tap && a.hold === b.hold && a.double === b.double && a.tapHold === b.tapHold;

export function useRipple(
  keys: readonly GeometryKey[],
  canvas: Bounds,
  layerKey: string | undefined,
  descriptions: readonly (KeyDescription | null)[],
  overrides: readonly (Print | undefined)[] | undefined,
  leds: ReadonlyMap<number, string> | undefined,
  from: number | null,
) {
  const reduce = useMediaQuery("(prefers-reduced-motion: reduce)");
  const frame = useMemo(() => ({
    layerKey, leds, prints: descriptions.map((value, i) => overrides?.[i] ?? value?.legend ?? null),
  }), [layerKey, leds, descriptions, overrides]);
  const [previous, setPrevious] = useState(frame);
  const [ripple, setRipple] = useState<Ripple | null>(null);
  if (previous !== frame) {
    setPrevious(frame);
    if (previous.layerKey !== layerKey && !reduce) {
      const source = from === null ? undefined : keys[from];
      const origin = source ? keyCenter(source, canvas) : { x: canvas.width / 2, y: canvas.height };
      const delays = keys.map((key) => {
        const c = keyCenter(key, canvas);
        return Math.hypot(c.x - origin.x, c.y - origin.y) * RIPPLE_MS_PER_UNIT;
      });
      setRipple({ origin, delays, prints: previous.prints, leds: previous.leds });
    }
  }
  useEffect(() => {
    if (!ripple) return;
    const timer = window.setTimeout(() => setRipple(null), Math.max(0, ...ripple.delays) + RIPPLE_TAIL_MS);
    return () => window.clearTimeout(timer);
  }, [ripple]);
  if (!ripple || reduce) return { delays: null, outgoing: null, origin: null, previousLeds: undefined };
  const outgoing = ripple.prints.map((old, i) => old !== null && !samePrint(old, frame.prints[i] ?? null) ? old : null);
  return { delays: ripple.delays, outgoing, origin: ripple.origin, previousLeds: ripple.leds };
}
