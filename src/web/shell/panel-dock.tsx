import type { ReactNode } from "react";
import { createPortal } from "react-dom";

export function createPanelDock() {
  const host = document.createElement("div");
  host.className = "panel-dock";
  let focus: HTMLElement | null = null;

  function attach(slot: HTMLDivElement | null) {
    if (slot === null) {
      const current = document.activeElement;
      focus = current instanceof HTMLElement && host.contains(current) ? current : null;
      if (focus) queueMicrotask(() => { focus = null; });
      return;
    }
    slot.append(host);
    if (focus && host.contains(focus)) focus.focus({ preventScroll: true });
    focus = null;
  }

  return {
    outlet: <div className="panel-dock" ref={attach} />,
    render: (card: ReactNode) => createPortal(card, host),
  };
}
