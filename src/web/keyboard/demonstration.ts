export type Demonstration = {
  first: number;
  second: number;
  action: "hold" | "toggle" | "tap" | "together" | "roll";
  waitMs?: number;
};

export function pressTiming(action: Demonstration["action"], waitMs = 0) {
  if (action === "roll") return { first: { delay: 270, duration: 440 }, second: { delay: 436, duration: 260 }, result: 580 };
  const second = action === "together" ? 120 : action === "hold" ? Math.max(470, waitMs + 300) : 470;
  return {
    first: { delay: 120, duration: action === "hold" ? second + 330 : 260 },
    second: { delay: second, duration: 260 },
    result: second + 72,
  };
}

export function demonstrate(action: Demonstration["action"], first?: Element | null, second?: Element | null, output?: Element | null, waitMs = 0) {
  if (typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const timing = pressTiming(action, waitMs);
  const press = (key: Element | null | undefined, { delay, duration }: typeof timing.first) => {
    const body = key?.querySelector(".cap-body");
    if (!body?.animate) return;
    const pressed = { translate: "0 7%", scale: "0.96" };
    const rest = { translate: "0 0%", scale: "1" };
    return body.animate([
      { ...rest, offset: 0, easing: "cubic-bezier(.3,0,.5,1)" },
      { ...pressed, offset: 76 / duration },
      { ...pressed, offset: 1 - 120 / duration, easing: "cubic-bezier(.23,1,.32,1)" },
      { ...rest, offset: 1 },
    ], { delay, duration });
  };
  const animations = [
    press(first, timing.first),
    press(second, timing.second),
    ...(action === "roll" ? Array.from(output?.children ?? [], (letter, index) =>
      letter.animate?.([{ opacity: 0, translate: "0 12%" }, { opacity: 1, translate: "0 0%" }],
        { delay: timing.result + index * 110, duration: 160, fill: "backwards", easing: "ease-out" }))
      : [output?.animate?.([{ opacity: 0.6, scale: "0.97" }, { opacity: 1, scale: "1" }],
        { delay: timing.result, duration: 220, fill: "backwards", easing: "ease-out" })]),
  ];
  return () => {
    for (const animation of animations) {
      if (!animation) continue;
      void animation.finished.catch((error: unknown) => {
        if (!(error instanceof Error && error.name === "AbortError")) throw error;
      });
      animation.cancel();
    }
  };
}
