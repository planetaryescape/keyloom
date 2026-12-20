import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import type { GeometryKey } from "../../boards/schema.ts";
import { boardBounds, keyRect, type KeyRect } from "./geometry.ts";
import { ARROWS, neighbour } from "./navigate.ts";
import type { TouchGroup } from "./touch-groups.ts";

export interface ChooserKey {
  /** What the cap prints, shown on a small cap in the button. */
  legend: string;
  /** What the key does, in words: the button's visible name. */
  headline: string;
}

interface TouchChooserProps {
  groups: readonly TouchGroup[];
  describe: (index: number) => ChooserKey | null;
  keys: readonly GeometryKey[];
  magnify: (index: number, rect: KeyRect, unit: number, label: string, choose: () => void) => ReactNode;
  onChoose: (index: number) => void;
}

const CLOSE_UP_UNIT = 50;

/**
 * On a touch screen, keys too small to tap one by one share one target, which opens a chooser with a full-size button per key (D-687).
 * The targets are hidden from assistive technology: each key keeps its own button on the board, which a screen reader and the keyboard use.
 * Only a finger or a pen opens the chooser. A mouse on a touch screen reaches each key itself: the targets let it through while it is over
 * them.
 */
export function TouchChooser({ groups, describe, keys, magnify, onChoose }: TouchChooserProps) {
  const [open, setOpen] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const chooser = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const nearest = useRef(0);
  const pointer = useRef("");
  const [mouseOver, setMouseOver] = useState(false);
  const group = groups.find((g) => g.keys.join() === open) ?? null;
  // The board rebuilds its groups on every render, so focus follows the open group's keys, not the object.
  const openId = group === null ? null : open;
  const bounds = group && group.keys.length > 4 ? boardBounds(group.keys.map((i) => keys[i] as GeometryKey)) : null;

  useLayoutEffect(() => {
    const sheet = dialog.current;
    if (openId === null || !sheet) return;
    sheet.showModal();
    const target = chooser.current?.querySelectorAll("button")[nearest.current];
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "center", inline: "center" });
    return () => sheet.close();
  }, [openId]);

  useEffect(() => {
    if (openId === null) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (dialog.current?.contains(target) || target?.closest?.("[data-touch-group]")) return;
      setOpen(null);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [openId]);

  useEffect(() => {
    if (!mouseOver) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && overTarget(event.clientX, event.clientY)) return;
      setMouseOver(false);
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      if (overTarget(event.clientX, event.clientY)) {
        pointer.current = event.pointerType;
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      }
      setMouseOver(false);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [mouseOver]);

  function close() {
    const first = group === null ? null : dialog.current?.parentElement?.querySelector<HTMLElement>(`[data-key-index="${group.keys[0]}"]`);
    dialog.current?.close();
    setOpen(null);
    const back = opener.current !== null && opener.current.isConnected && opener.current !== document.body ? opener.current : first;
    back?.focus({ preventScroll: true });
  }

  // A mouse press that reached a target before the mouse moved over it goes on to the key under it.
  function passToKey(event: MouseEvent<HTMLDivElement>) {
    const target = event.currentTarget;
    target.style.pointerEvents = "none";
    const cap = document.elementFromPoint?.(event.clientX, event.clientY)?.closest<HTMLElement>("[data-key-index]") ?? null;
    target.style.pointerEvents = "";
    setMouseOver(true);
    if (cap === null) return;
    const extend = event.shiftKey || event.metaKey || event.ctrlKey;
    if (!extend) cap.focus({ preventScroll: true });
    cap.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY, shiftKey: event.shiftKey, metaKey: event.metaKey, ctrlKey: event.ctrlKey }));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    const direction = ARROWS[event.key];
    if (!direction || !group) return;
    const items = [...(chooser.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const at = items.findIndex((item) => item === document.activeElement);
    const from = group.keys[at];
    if (bounds && from !== undefined) {
      event.preventDefault();
      const next = neighbour(keys, from, direction, new Set(group.keys));
      if (next !== null) items[group.keys.indexOf(next)]?.focus();
      return;
    }
    if (direction !== "down" && direction !== "up") return;
    const next = event.key === "ArrowDown" ? items[(at + 1) % items.length] : items[(at - 1 + items.length) % items.length];
    event.preventDefault();
    next?.focus();
  }

  return (
    <>
      {groups.map((g) => (
        <div
          key={g.keys.join()}
          className="touch-group"
          data-touch-group=""
          data-open={g.keys.join() === open}
          data-mouse-over={mouseOver}
          aria-hidden="true"
          style={{ left: g.box.left, top: g.box.top, width: g.box.width, height: g.box.height }}
          onPointerOver={(event) => {
            if (event.pointerType === "mouse") setMouseOver(true);
          }}
          onPointerDown={(event) => {
            pointer.current = event.pointerType;
            // Read before the press moves focus, and only from outside a chooser, so Escape has somewhere to go back to.
            if (open === null) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onClick={(event) => {
            event.stopPropagation();
            const via = pointer.current;
            pointer.current = "";
            if (via !== "touch" && via !== "pen") {
              if (via === "mouse") passToKey(event);
              return;
            }
            if (g.keys.join() === open) {
              setOpen(null);
              return;
            }
            nearest.current = g.keys.length > 4 ? closestButton(event, g) : 0;
            setOpen(g.keys.join());
          }}
        />
      ))}
      {group === null ? null : (
        <dialog
          ref={dialog}
          className="touch-detail"
          aria-label="Choose a key"
          onKeyDown={onKeyDown}
          onCancel={(event) => { event.preventDefault(); close(); }}
          onClick={(event) => { if (event.target === event.currentTarget) close(); }}
          onPointerDown={(event) => event.stopPropagation()}
          onPointerUp={(event) => event.stopPropagation()}
        >
          <div className="touch-detail-head">
            Choose a key
            <button type="button" className="icon-button" aria-label="Close key chooser" onClick={close}><X size={16} /></button>
          </div>
          <div className="touch-detail-scroll">
            <div ref={chooser} className="touch-chooser" style={bounds ? { width: bounds.width * CLOSE_UP_UNIT, height: bounds.height * CLOSE_UP_UNIT } : undefined}>
              {group.keys.map((index) => {
                const key = describe(index);
                if (key === null) return null;
                const choose = () => {
                  dialog.current?.close();
                  setOpen(null);
                  onChoose(index);
                };
                const label = `Key ${index + 1}. ${key.headline}`;
                if (bounds) return magnify(index, keyRect(keys[index] as GeometryKey, bounds), CLOSE_UP_UNIT, label, choose);
                return (
                  <button
                    key={index}
                    type="button"
                    className="touch-chooser-key"
                    aria-label={label}
                    onClick={choose}
                  >
                    <span className="touch-chooser-cap" aria-hidden="true">{key.legend}</span>
                    <span className="touch-chooser-name">{key.headline}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}

function overTarget(x: number, y: number): boolean {
  return [...document.querySelectorAll("[data-touch-group]")].some((target) => {
    const box = target.getBoundingClientRect();
    return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  });
}

function closestButton(event: MouseEvent<HTMLDivElement>, group: TouchGroup): number {
  let best = 0;
  let distance = Infinity;
  for (const [order, index] of group.keys.entries()) {
    const cap = event.currentTarget.parentElement?.querySelector(`[data-key-index="${index}"]`);
    if (!cap) continue;
    const rect = cap.getBoundingClientRect();
    const delta = Math.hypot(rect.left + rect.width / 2 - event.clientX, rect.top + rect.height / 2 - event.clientY);
    if (delta < distance) {
      best = order;
      distance = delta;
    }
  }
  return best;
}
