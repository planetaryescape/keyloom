import { ArrowLeftRight } from "lucide-react";
import { useLayoutEffect, useRef, type PointerEvent } from "react";
import { LONG_PRESS_MS, TOUCH_SLOP_PX } from "../keyboard/useKeyDrag.ts";

interface Props {
  from: string;
  to: string;
  tapsOnly?: boolean;
  disabled: boolean;
  onPreview: (show: boolean) => void;
  onSwap: () => void;
}

export function SwapButton({ from, to, tapsOnly, disabled, onPreview, onSwap }: Props) {
  const name = `${tapsOnly ? "Swap taps on" : "Swap"} ${from} and ${to}`;
  const label = tapsOnly ? "Swap taps" : name.length > 15 ? "Swap instead" : name;
  const press = useRef<{ id: number; x: number; y: number; at: number; timer: number } | null>(null);
  const skipClick = useRef(false);
  useLayoutEffect(() => () => window.clearTimeout(press.current?.timer), []);

  function begin(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    window.clearTimeout(press.current?.timer);
    press.current = null;
    skipClick.current = false;
    if (event.pointerType !== "touch") return;
    const timer = window.setTimeout(() => {
      skipClick.current = true;
      onPreview(true);
    }, LONG_PRESS_MS);
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, timer };
  }

  function track(event: PointerEvent<HTMLButtonElement>) {
    const active = press.current;
    if (active?.id !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - active.x, event.clientY - active.y) > TOUCH_SLOP_PX;
    if (event.type === "pointermove" && !moved) return;
    window.clearTimeout(active.timer);
    press.current = null;
    skipClick.current ||= moved || event.type !== "pointerup" || event.timeStamp - active.at >= LONG_PRESS_MS;
    onPreview(false);
  }

  return (
    <button
      className="card-swap-offer"
      type="button"
      disabled={disabled}
      aria-label={name}
      aria-description={`${from} sends ${to}. ${to} sends ${from}.${tapsOnly ? " Holds and timing stay in place." : ""}`}
      onPointerDown={begin}
      onPointerMove={track}
      onPointerUp={track}
      onPointerCancel={track}
      onContextMenu={(event) => { if (press.current) event.preventDefault(); }}
      onPointerEnter={(event) => { if (event.pointerType !== "touch") onPreview(true); }}
      onPointerLeave={() => onPreview(false)}
      onFocus={() => onPreview(true)}
      onBlur={() => onPreview(false)}
      onClick={(event) => {
        if (event.detail > 0 && skipClick.current) onPreview(false);
        else onSwap();
      }}
    >
      <ArrowLeftRight size={14} aria-hidden="true" />{label}
    </button>
  );
}
