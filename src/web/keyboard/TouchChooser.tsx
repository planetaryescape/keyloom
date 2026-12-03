import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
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
 */
export function TouchChooser({ groups, describe, board, onChoose }: TouchChooserProps) {
  const [open, setOpen] = useState<string | null>(null);
  const chooser = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const group = groups.find((g) => g.keys.join() === open) ?? null;

  useEffect(() => {
    if (group === null) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (chooser.current?.contains(target) || target?.closest?.("[data-touch-group]")) return;
      setOpen(null);
    };
    document.addEventListener("pointerdown", onPointer);
    chooser.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [group]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      setOpen(null);
      if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus({ preventScroll: true });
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
          aria-hidden="true"
          style={{ left: g.box.left, top: g.box.top, width: g.box.width, height: g.box.height }}
          onClick={(event) => {
            event.stopPropagation();
            if (g.keys.join() === open) {
              setOpen(null);
              return;
            }
            opener.current = document.activeElement;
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

function place(group: TouchGroup, board: { width: number; height: number }): CSSProperties {
  const { left, top, width, height } = group.box;
  const across: CSSProperties = left + width / 2 > board.width / 2 ? { right: board.width - (left + width) } : { left };
  const down: CSSProperties = top + height / 2 > board.height / 2 ? { bottom: board.height - top + GAP_PX } : { top: top + height + GAP_PX };
  return { ...across, ...down };
}
