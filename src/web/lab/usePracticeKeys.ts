import { useCallback, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { keptDefinitions } from "../../layout/kept-behaviours.ts";
import { nativeTapCode } from "../../layout/native-tap.ts";
import type { Binding, Passthrough } from "../../layout/schema.ts";
import { keyForChar } from "../panel/slots.ts";
import type { ShowGuide } from "./practice-prompt.ts";

export type Pair = { key: string; then: string };

export function usePracticeKeys(
  root: RefObject<HTMLElement | null>,
  bindings: readonly Binding[] | undefined,
  listening: boolean,
  passthrough?: readonly Passthrough[],
) {
  const timers = useRef(new Map<HTMLElement, number>());
  const kept = useMemo(() => keptDefinitions(passthrough ?? []), [passthrough]);
  const key = useCallback((ch: string) => {
    const code = keyForChar(ch)?.name;
    if (!code || !bindings) return null;
    const at = bindings.findIndex((b) =>
      (b.kind === "key" && b.code === code)
      || (b.kind === "holdTap" && b.tap.code === code)
      || (b.kind === "native" && nativeTapCode(b, kept) === code),
    );
    return at < 0 ? null : root.current?.querySelector<HTMLElement>(`.keyboard [data-key-index="${at}"]`) ?? null;
  }, [root, bindings, kept]);

  useLayoutEffect(() => {
    if (!listening) return;
    const active = timers.current;
    return () => {
      for (const [cap, timer] of active) {
        clearTimeout(timer);
        delete cap.dataset.labLit;
      }
      active.clear();
    };
  }, [listening]);

  const onType = useCallback((ch: string) => {
    const cap = key(ch);
    if (!cap) return;
    const active = timers.current;
    window.clearTimeout(active.get(cap));
    cap.dataset.labLit = "true";
    active.set(cap, window.setTimeout(() => {
      active.delete(cap);
      delete cap.dataset.labLit;
    }, 185));
  }, [key]);

  const onPrompt = useCallback((pair: Pair) => {
    const hold = key(pair.key);
    const tap = key(pair.then);
    if (hold) hold.dataset.practice = "hold";
    if (tap) tap.dataset.practice = "tap";
    return () => {
      if (hold) delete hold.dataset.practice;
      if (tap) delete tap.dataset.practice;
    };
  }, [key]);

  const onGuide = useCallback<ShowGuide>(({ hold, taps }) => {
    const caps: HTMLElement[] = [];
    for (const char of new Set((hold ?? "") + taps)) {
      const cap = key(char);
      if (!cap) continue;
      cap.dataset.practice = hold === char ? "hold" : "guide";
      caps.push(cap);
    }
    return () => { for (const cap of caps) delete cap.dataset.practice; };
  }, [key]);

  return { onType, onPrompt, onGuide };
}
