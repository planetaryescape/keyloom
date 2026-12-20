import { useLayoutEffect, useRef, type RefObject } from "react";

export type KeyTravel = {
  positions: readonly number[];
  transfer?: { from: number; to: number };
  part?: "tap" | "hold";
};

function movingPart(key: HTMLButtonElement, part: KeyTravel["part"]) {
  if (!part) return key.querySelector<HTMLElement>(".cap-body");
  if (part === "hold") return key.querySelector<HTMLElement>(".cap-print:not(.cap-out):not([data-detail=true]) .cap-front");
  return key.querySelector<HTMLElement>(".cap-print:not(.cap-out):not([data-detail=true]) .cap-tap:not(.cap-compact-probe), .cap-print:not(.cap-out)[data-detail=true] .cap-detail");
}

function path(from: HTMLButtonElement, to: HTMLButtonElement, unit: number, part: KeyTravel["part"]): Keyframe[] {
  if (part && (from.matches('[data-shaped="true"]') || to.matches('[data-shaped="true"]'))) return [];
  const start = (part ? movingPart(from, part) : from)?.getBoundingClientRect();
  const end = (part ? movingPart(to, part) : to)?.getBoundingClientRect();
  if (!start || !end) return [];
  const dx = start.x + start.width / 2 - end.x - end.width / 2;
  const dy = start.y + start.height / 2 - end.y - end.height / 2;
  const distance = Math.hypot(dx, dy);
  if (distance < 1 || !start.width || !end.width) return [];
  const upright = part && to.dataset.upright === "true";
  const rotation = new DOMMatrixReadOnly(upright ? undefined : to.style.transform || undefined).inverse();
  const { x, y } = rotation.transformPoint({ x: dx, y: dy, w: 0 });
  const bend = Math.min(0.6, 0.68 * unit / distance);
  const scale = part ? 1 : Math.min(1.15, Math.max(0.8, start.width / end.width));
  return [
    { transform: `translate(${x}px, ${y}px) scale(${scale})`, offset: 0, easing: "cubic-bezier(.3,0,.64,.49)" },
    { transform: `translate(${x / 2 - y * bend}px, ${y / 2 + x * bend}px) scale(1.1)`, offset: 0.35, easing: "cubic-bezier(.33,.51,.71,1)" },
    { transform: "translate(0, 0) scale(1.015)", offset: 0.68 },
  ];
}

export function useKeyTravel(keys: RefObject<(HTMLButtonElement | null)[]>, travel: KeyTravel | null) {
  const last = useRef<KeyTravel | null>(null);
  useLayoutEffect(() => {
    if (!travel || travel === last.current) return;
    last.current = travel;
    if (typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pair = travel.transfer;
    const moves = travel.positions.flatMap((position) => {
      const key = keys.current[position];
      if (!key) return [];
      const part = movingPart(key, travel.part);
      if (!part?.animate) return [];
      const origin = pair && keys.current[position === pair.to ? pair.from : pair.to];
      const unit = Number.parseFloat(key.style.getPropertyValue("--u"));
      const arc = origin ? path(origin, key, unit, travel.part) : [];
      return [{ key, part, arc, unit }];
    });
    const stops = moves.map(({ key, part, arc, unit }) => {
      const crossing = arc.length > 0;
      if (crossing) key.dataset.travelling = travel.part ?? "";
      const animation = part.animate([
        ...arc,
        { transform: `translateY(${unit * 0.085}px) scale(0.96)`, offset: crossing ? 0.77 : 0.25 },
        { transform: `translateY(${unit * -0.022}px) scale(1.006)`, offset: crossing ? 0.91 : 0.68 },
      ], { duration: crossing ? 390 : 268, easing: "ease-in-out" });
      const release = () => { delete key.dataset.travelling; };
      animation.onfinish = release;
      return () => { animation.cancel(); release(); };
    });
    return () => { for (const stop of stops) stop(); };
  }, [keys, travel]);
}
