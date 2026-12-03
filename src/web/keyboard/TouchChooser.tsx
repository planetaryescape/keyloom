import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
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
  /** The drawn board's size in px, to open the chooser on the side with room. */
  board: { width: number; height: number };
  onChoose: (index: number) => void;
}

const GAP_PX = 6;

/**
 * On a touch screen, keys too small to tap one by one share one target, which opens a chooser with a full-size button per key (D-687).
 * The targets are hidden from assistive technology: each key keeps its own button on the board, which a screen reader and the keyboard use.
 * Only a finger or a pen opens the chooser. A mouse on a touch screen reaches each key itself: the targets let it through while it is over
 * them.
 */
export function TouchChooser({ groups, describe, board, onChoose }: TouchChooserProps) {
  const [open, setOpen] = useState<string | null>(null);
  const chooser = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const pointer = useRef("");
  const [mouseOver, setMouseOver] = useState(false);
  const group = groups.find((g) => g.keys.join() === open) ?? null;
  // The board rebuilds its groups on every render, so focus follows the open group's keys, not the object.
  const openId = group === null ? null : open;

  useEffect(() => {
    if (openId === null) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (chooser.current?.contains(target) || target?.closest?.("[data-touch-group]")) return;
      setOpen(null);
    };
    document.addEventListener("pointerdown", onPointer);
    chooser.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [openId]);

  useEffect(() => {
    if (!mouseOver) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && overTarget(event.clientX, event.clientY)) return;
      setMouseOver(false);
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") setMouseOver(false);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [mouseOver]);

  function close() {
    const first = group === null ? null : chooser.current?.parentElement?.querySelector<HTMLElement>(`[data-key-index="${group.keys[0]}"]`);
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

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = [...(chooser.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const at = items.findIndex((item) => item === document.activeElement);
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
            setOpen(g.keys.join());
          }}
        />
      ))}
      {group === null ? null : (
        <div ref={chooser} className="touch-chooser" role="dialog" aria-label="Choose a key" style={place(group, board)} onKeyDown={onKeyDown}>
          {group.keys.map((index) => {
            const key = describe(index);
            if (key === null) return null;
            return (
              <button
                key={index}
                type="button"
                className="touch-chooser-key"
                aria-label={`Key ${index + 1}. ${key.headline}`}
                onClick={() => {
                  setOpen(null);
                  onChoose(index);
                }}
              >
                <span className="touch-chooser-cap" aria-hidden="true">{key.legend}</span>
                <span className="touch-chooser-name">{key.headline}</span>
              </button>
            );
          })}
        </div>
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

function place(group: TouchGroup, board: { width: number; height: number }): CSSProperties {
  const { left, top, width, height } = group.box;
  const across: CSSProperties = left + width / 2 > board.width / 2 ? { right: board.width - (left + width) } : { left };
  const down: CSSProperties = top + height / 2 > board.height / 2 ? { bottom: board.height - top + GAP_PX } : { top: top + height + GAP_PX };
  return { ...across, ...down };
}
