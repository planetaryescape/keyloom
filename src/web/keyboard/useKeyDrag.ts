import { useMotionValue } from "motion/react";
import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

interface KeyDrag {
  from: number;
  over: number | null;
  copy: boolean;
}

interface Options {
  enabled: boolean;
  scope: string;
  onDrop: (from: number, to: number, copy: boolean) => void;
}

const MOUSE_SLOP_PX = 5;
export const TOUCH_SLOP_PX = 10;
export const LONG_PRESS_MS = 380;

export function useKeyDrag({ enabled, scope, onDrop }: Options) {
  const [drag, setDrag] = useState<KeyDrag | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const dragged = useRef(false);
  const cancel = useRef<(() => void) | null>(null);
  const latest = useRef(onDrop);
  useLayoutEffect(() => { latest.current = onDrop; }, [onDrop]);
  useLayoutEffect(() => () => cancel.current?.(), [enabled, scope]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>, from: number) => {
      if (event.button !== 0 || !event.isPrimary) return;
      cancel.current?.();
      dragged.current = false;
      const source = event.currentTarget;
      const board = source.closest(".keyboard");
      if (!enabled || board === null) return;
      const { clientX: startX, clientY: startY, pointerId } = event;
      const touch = event.pointerType === "touch";
      const controller = new AbortController();
      const options = { signal: controller.signal, capture: true };
      let active = false;
      let copy = event.altKey;
      let target: HTMLElement | null = null;
      let timer = 0;

      const hit = (px: number, py: number) => {
        const key = document.elementFromPoint(px, py)?.closest<HTMLElement>("button[data-key-index]");
        return key && key !== source && key.closest(".keyboard") === board ? key : null;
      };
      const stop = () => {
        controller.abort();
        window.clearTimeout(timer);
        cancel.current = null;
        if (!active) return;
        delete source.dataset.dragging;
        if (target !== null) delete target.dataset.drop;
        setDrag(null);
      };
      const preview = (next: HTMLElement | null, copying: boolean) => {
        if (active && target === next && copy === copying) return;
        if (target !== null) delete target.dataset.drop;
        active = true;
        dragged.current = true;
        source.dataset.dragging = "true";
        target = next;
        copy = copying;
        if (target !== null) target.dataset.drop = "true";
        setDrag({ from, over: target === null ? null : Number(target.dataset.keyIndex), copy });
      };
      const follow = (px: number, py: number, copying: boolean) => {
        x.set(Math.max(8, Math.min(window.innerWidth - 176, px - 84)));
        y.set(py < 118 ? py + 38 : py - 106);
        preview(hit(px, py), copying);
      };
      const move = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        if (!active) {
          const distance = Math.hypot(e.clientX - startX, e.clientY - startY);
          if (touch) {
            if (distance > TOUCH_SLOP_PX) stop();
            return;
          }
          if (distance <= MOUSE_SLOP_PX) return;
        }
        follow(e.clientX, e.clientY, e.altKey);
      };
      const up = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        const to = active && target !== null && hit(e.clientX, e.clientY) === target ? Number(target.dataset.keyIndex) : null;
        stop();
        if (to !== null && Number.isInteger(to)) latest.current(from, to, copy);
      };
      const key = (e: KeyboardEvent) => {
        if (e.key === "Escape" && e.type === "keydown") {
          if (active) {
            e.preventDefault();
            e.stopPropagation();
          }
          stop();
        } else if (e.key === "Alt") {
          if (active) preview(target, e.altKey);
          else copy = e.altKey;
        }
      };
      window.addEventListener("pointermove", move, options);
      window.addEventListener("pointerup", up, options);
      window.addEventListener("pointercancel", (e) => { if (e.pointerId === pointerId) stop(); }, options);
      window.addEventListener("blur", stop, { signal: controller.signal });
      window.addEventListener("keydown", key, options);
      window.addEventListener("keyup", key, options);
      window.addEventListener("contextmenu", (e) => { if (active || touch) e.preventDefault(); }, options);
      cancel.current = stop;
      if (touch) timer = window.setTimeout(() => follow(startX, startY, copy), LONG_PRESS_MS);
    },
    [enabled, x, y],
  );

  return { drag, x, y, onPointerDown, wasDrag: () => dragged.current };
}
