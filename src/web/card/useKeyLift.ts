import { useLayoutEffect, type RefObject } from "react";

function landing(hero: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let node: Element | null = hero; node instanceof HTMLElement; node = node.offsetParent) {
    x += node.offsetLeft;
    y += node.dataset.landing === undefined ? node.offsetTop : Number(node.dataset.landing);
  }
  for (let parent = hero.parentElement; parent; parent = parent.parentElement) {
    x -= parent.scrollLeft;
    y -= parent.scrollTop;
  }
  return { x, y, width: hero.offsetWidth, height: hero.offsetHeight };
}

export function useKeyLift(workbench: RefObject<HTMLDivElement | null>, position: number | null) {
  useLayoutEffect(() => {
    const root = workbench.current;
    if (!root || position === null || typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const key = root.querySelector<HTMLElement>(`.keyboard button[data-key-index="${position}"]`);
    const hero = root.querySelector<HTMLElement>(".key-card .hero-cap");
    if (!key || !hero?.animate) return;
    const start = key.getBoundingClientRect();
    if (!start.width || start.right < 0 || start.left > window.innerWidth) return;
    const lift = document.createElement("div");
    lift.className = "key-lift card-hero";
    lift.inert = true;
    lift.setAttribute("aria-hidden", "true");
    let arrive: Animation | undefined;
    let flight: Animation | undefined;
    const controller = new AbortController();
    const finish = () => {
      controller.abort();
      cancelAnimationFrame(frame);
      arrive?.cancel();
      flight?.cancel();
      lift.remove();
    };
    const frame = requestAnimationFrame(() => {
      const end = landing(hero);
      if (!hero.isConnected || !end.width || !end.height || end.y + end.height < 0 || end.y > window.innerHeight) return finish();
      const dx = start.left + start.width / 2 - end.x - end.width / 2;
      const dy = start.top + start.height / 2 - end.y - end.height / 2;
      lift.style.left = `${end.x}px`;
      lift.style.top = `${end.y}px`;
      arrive = hero.animate([{ opacity: 0 }, { opacity: 0, offset: 0.52 }, { opacity: 1 }], { duration: 244 });
      const snapshot = hero.cloneNode(true);
      if (!(snapshot instanceof HTMLElement)) return finish();
      snapshot.removeAttribute("id");
      for (const node of snapshot.querySelectorAll("[id]")) node.removeAttribute("id");
      lift.append(snapshot);
      document.body.append(lift);
      flight = lift.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${Math.min(1, start.height / end.height)})`, opacity: 0.85 },
        { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 14}px) scale(0.88)`, opacity: 1, offset: 0.47 },
        { transform: "translate(0, 0) scale(1)", opacity: 1, offset: 0.88 },
        { transform: "translate(0, 0) scale(1)", opacity: 0 },
      ], { duration: 244, easing: "cubic-bezier(.23,.61,.38,1)" });
      flight.onfinish = finish;
    });
    for (const event of ["keydown", "pointerdown", "resize"]) {
      window.addEventListener(event, finish, { capture: true, signal: controller.signal });
    }
    return finish;
  }, [workbench, position]);
}
