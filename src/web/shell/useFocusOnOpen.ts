import { useEffect, type RefObject } from "react";

export function useFocusOnOpen(root: RefObject<HTMLElement | null>, open: string | null, heading = "h2"): void {
  useEffect(() => {
    const element = root.current;
    if (open === null || element === null) return;
    const before = document.activeElement;
    const opener = before instanceof HTMLElement && before !== document.body && !element.contains(before) ? before : null;
    const target = element.querySelector<HTMLElement>(heading);
    if (target !== null) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
    return () => {
      const now = document.activeElement;
      const lost = now === null || now === document.body || element.contains(now);
      if (opener !== null && opener.isConnected && lost) opener.focus({ preventScroll: true });
    };
  }, [open, root, heading]);
}
