import { Cpu } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ChatProviderStatus } from "../../api/http.ts";
import { ProviderForm } from "./ProviderForm.tsx";
import { ModelSetup } from "./ModelSetup.tsx";
import { PROVIDER_NAMES, providerName } from "./setup-words.ts";
import type { Pinned } from "./transcript.ts";

interface Props {
  token: string;
  status: ChatProviderStatus | null;
  /** The provider and model the open conversation started on; it can't switch (D-111). */
  pinned: Pinned | null;
  onChanged: (status: ChatProviderStatus) => void;
  /** Re-reads the status, when a key save finds it changed under the page (an environment key appeared, the store went away). */
  onReload: () => void;
  reading?: boolean;
  menuOpened?: { open: boolean; onClose: () => void };
}

// Which model answers, and the way to change it for the next conversation (19#choosing-a-provider).
// The choice goes to the data directory's config.json; a conversation already going keeps its own.
export function ProviderPicker({ token, status, pinned, onChanged, onReload, menuOpened, reading = false }: Props) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLFormElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const shownOpen = menuOpened === undefined ? open : menuOpened.open && open;
  // Opened from the bar's menu: start from what the next conversation would use, each time it opens.
  const outsideOpen = menuOpened?.open ?? false;
  useEffect(() => {
    if (outsideOpen) setOpen(true);
  }, [outsideOpen]);

  useLayoutEffect(() => {
    const element = picker.current;
    if (!shownOpen || element === null) return;
    const chat = bar.current?.closest(".chat");
    const trigger = bar.current?.querySelector<HTMLElement>(".provider-change")
      ?? chat?.querySelector<HTMLElement>('.chat-model[aria-expanded="true"], .bar-more')
      ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    returnFocus.current = trigger;
    const position = () => {
      const viewport = window.visualViewport;
      const left = viewport?.offsetLeft ?? 0;
      const top = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? window.innerWidth;
      const height = viewport?.height ?? window.innerHeight;
      element.style.width = `${Math.max(0, Math.min(340, width - 24))}px`;
      element.style.maxHeight = `${Math.max(0, height - 24)}px`;
      const anchor = trigger?.getBoundingClientRect() ?? bar.current?.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      const x = Math.max(left + 12, Math.min(anchor?.left ?? left + 12, left + width - bounds.width - 12));
      const above = (anchor?.top ?? top + 12) - bounds.height - 8;
      const below = (anchor?.bottom ?? top + 12) + 8;
      const y = above >= top + 12 ? above : Math.min(below, top + height - bounds.height - 12);
      element.style.left = `${x}px`;
      // The anchor may still have its pre-resize position when the viewport has changed.
      // Placement preference never overrides the final viewport bounds.
      element.style.top = `${Math.max(top + 12, Math.min(y, top + height - bounds.height - 12))}px`;
    };
    position();
    (element.querySelector<HTMLElement>("input:checked:enabled") ?? element.querySelector<HTMLElement>("input:enabled, button:enabled"))?.focus({ preventScroll: true });
    let frame = 0;
    const schedulePosition = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => { frame = 0; position(); });
    };
    const observer = new ResizeObserver(schedulePosition);
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !element.contains(event.target) && !trigger?.contains(event.target)) {
        setOpen(false);
        menuOpened?.onClose();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape, true);
    observer.observe(element);
    // The shell can finish resizing the chat after the window's resize frame.
    if (chat) observer.observe(chat);
    window.addEventListener("resize", schedulePosition);
    window.addEventListener("scroll", schedulePosition, true);
    window.visualViewport?.addEventListener("resize", schedulePosition);
    window.visualViewport?.addEventListener("scroll", schedulePosition);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape, true);
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedulePosition);
      window.removeEventListener("scroll", schedulePosition, true);
      window.visualViewport?.removeEventListener("resize", schedulePosition);
      window.visualViewport?.removeEventListener("scroll", schedulePosition);
    };
  }, [shownOpen, status === null]);

  if (status === null && pinned === null && menuOpened === undefined) return null;
  const shown = pinned ? { provider: pinned.provider, model: pinned.model } : (status?.active ?? null);
  const current = status?.providers.find((candidate) => candidate.id === shown?.provider);
  const close = () => {
    setOpen(false);
    menuOpened?.onClose();
    if (returnFocus.current?.isConnected) returnFocus.current.focus({ preventScroll: true });
  };
  return (
    <div ref={bar} className="provider-bar" data-from-menu={menuOpened !== undefined}>
      {menuOpened !== undefined ? null : <p className="chat-provider">
        <Cpu size={12} aria-hidden="true" />
        {shown === null ? (
          <span>No model set up</span>
        ) : (
          <>
            <span>{current ? providerName(current) : PROVIDER_NAMES[shown.provider]}</span>
            {shown.model === null ? null : <span className="chat-provider-model">{shown.model}</span>}
          </>
        )}
        {status === null ? null : (
          <button type="button" className="link-button provider-change" aria-expanded={open} onClick={() => { setSaved(null); setOpen(!open); }}>
            {open ? "Cancel" : shown ? "Change" : "Set up"}
          </button>
        )}
      </p>}
      {saved === null || open || menuOpened !== undefined ? null : (
        <p className="provider-saved" role="status">{pinned === null ? saved : `${saved} This conversation stays on ${PROVIDER_NAMES[pinned.provider]}.`}</p>
      )}
      {!shownOpen ? null : createPortal(
        status === null ? (
          <form role="dialog" aria-label="Model for the next conversation" ref={picker} className="provider-picker">
            <ModelSetup token={token} status={null} reading={reading} onChanged={onChanged} onReload={onReload} />
            <button type="button" className="button" onClick={close}>Close</button>
          </form>
        ) : (
          <ProviderForm token={token} status={status} saving={saving} setSaving={setSaving} onChanged={onChanged} onReload={onReload}
            panel={{ ref: picker, close, saved: next => {
              close();
              setSaved(next.active === null ? null : `Next conversation: ${PROVIDER_NAMES[next.active.provider]}, ${next.active.model}.`);
            } }} />
        ), document.body
      )}
    </div>
  );
}
