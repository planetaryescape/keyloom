import { useLayoutEffect, useRef, type RefObject } from "react";

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;

export function liftPath(from: Box, to: Box, width: number, height: number, t: number) {
  const x = from.left + from.width / 2;
  const y = from.top + from.height / 2;
  const dx = to.left + to.width / 2 - x;
  const dy = to.top + to.height / 2 - y;
  const distance = Math.hypot(dx, dy);
  const progress = 1 - (1 - t) ** 3 * (1 + 2.52 * t);
  const lift = Math.sin(progress * Math.PI);
  const turn = dx / Math.max(48, Math.abs(dx));
  const curve = Math.min(0.1, 28 / Math.max(1, distance)) * lift;
  const originScale = Math.min(1.04, Math.sqrt(from.width * from.height / (width * height)));
  return {
    left: x + dx * progress + turn * dy * curve - width / 2,
    top: y + dy * progress - Math.abs(dx) * curve - height / 2,
    angle: -turn * lift * 3.4,
    scale: originScale + (to.width / width - originScale) * progress + lift * 0.108,
  };
}

function visible(box: DOMRect) {
  return box.width > 0 && box.height > 0 && box.right > 0 && box.left < window.innerWidth && box.bottom > 0 && box.top < window.innerHeight;
}

export function useKeyLift(workbench: RefObject<HTMLDivElement | null>, position: number | null) {
  const origin = useRef<{ index: number; box: DOMRect } | null>(null);
  useLayoutEffect(() => {
    const captured = origin.current;
    origin.current = null;
    if (!captured || position !== captured.index || !visible(captured.box) || typeof matchMedia !== "function") return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const hero = workbench.current?.querySelector<HTMLElement>(".key-card .hero-cap");
    if (reduce.matches || !hero) return;

    const lift = document.createElement("div");
    lift.className = "key-lift card-hero";
    lift.inert = true;
    lift.setAttribute("aria-hidden", "true");
    const controller = new AbortController();
    const finish = () => {
      controller.abort();
      cancelAnimationFrame(frame);
      delete hero.dataset.lifting;
      lift.remove();
    };

    const start = captured.box;
    hero.dataset.lifting = "";
    let frame = requestAnimationFrame((startTime) => {
      const width = hero.offsetWidth;
      const height = hero.offsetHeight;
      const end = hero.getBoundingClientRect();
      if (!hero.isConnected || !width || !height || !visible(end)) return finish();
      const snapshot = hero.cloneNode(true);
      if (!(snapshot instanceof HTMLElement)) return finish();
      delete snapshot.dataset.lifting;
      snapshot.removeAttribute("id");
      for (const node of snapshot.querySelectorAll("[id]")) node.removeAttribute("id");
      lift.append(snapshot);
      document.body.append(lift);

      const duration = 192 + Math.min(94, Math.hypot(start.left - end.left, start.top - end.top) * 0.16);
      const move = (now: number) => {
        if (!hero.isConnected || now >= startTime + duration) return finish();
        const target = now === startTime ? end : hero.getBoundingClientRect();
        if (!visible(target)) return finish();
        const { left, top, angle, scale } = liftPath(start, target, width, height, (now - startTime) / duration);
        lift.style.transform = `translate3d(${left}px, ${top}px, 0) rotate(${angle}deg) scale(${scale})`;
        frame = requestAnimationFrame(move);
      };
      move(startTime);
    });
    for (const event of ["keydown", "pointerdown", "resize", "wheel", "touchmove"]) {
      window.addEventListener(event, finish, { capture: true, signal: controller.signal, passive: true });
    }
    reduce.addEventListener("change", finish, { signal: controller.signal });
    return finish;
  }, [workbench, position]);

  return (index: number) => {
    const key = workbench.current?.querySelector<HTMLElement>(`.keyboard button[data-key-index="${index}"]`);
    origin.current = key ? { index, box: key.getBoundingClientRect() } : null;
  };
}
