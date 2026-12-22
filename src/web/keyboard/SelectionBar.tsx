import { Menu } from "../shell/Menu.tsx";
import { ChevronDown, ClipboardPaste, Keyboard as KeyboardIcon, MousePointerClick, Repeat2, Spline, X } from "lucide-react";

/** Typed keys waiting to be given to the selected keys (16#moving-and-copying-keys). */
export interface QuickAssign {
  /** What each typed key is called, in the order typed. */
  labels: readonly string[];
  /** How many keys are selected, so the bar can say how many are left. */
  total: number;
}

interface Props {
  compact?: boolean;
  count: number;
  layerName: string;
  /** Taps select keys instead of opening them, for a screen with no Shift key. */
  selectMode: boolean;
  onSelectMode: (on: boolean) => void;
  onClear: () => void;
  onCombo: () => void;
  /** What is copied, in words ("Esc"), or null when nothing is. */
  copied: string | null;
  onPaste: () => void;
  onPasteHold?: (() => void) | undefined;
  onRepeat?: (() => void) | undefined;
  quick: QuickAssign | null;
  onQuickStart: () => void;
  onQuickApply: () => void;
  onQuickCancel: () => void;
  busy: boolean;
}

// The selection's size and what can be done with it, above the board where the keys are. The chat
// composer lists the same keys as chips.
export function SelectionBar({ compact = false, count, layerName, selectMode, onSelectMode, onClear, onCombo, copied, onPaste, onPasteHold, onRepeat, quick, onQuickStart, onQuickApply, onQuickCancel, busy }: Props) {
  if (quick !== null) {
    return (
      <div className="selection-bar" role="group" aria-label="Type to assign" data-mode="quick">
        <p className="selection-count" aria-live="polite">
          {quick.labels.length === 0
            ? `Type the keys for the ${quick.total} selected ${quick.total === 1 ? "key" : "keys"}, in order.`
            : `Typed ${quick.labels.join(" ")}. ${quick.labels.length} of ${quick.total}.`}
          <span className="muted"> Enter applies, Backspace undoes one, Esc cancels.</span>
        </p>
        <div className="selection-actions">
          <button type="button" className="button button-primary" disabled={quick.labels.length === 0 || busy} onClick={onQuickApply}>
            Apply {quick.labels.length} {quick.labels.length === 1 ? "key" : "keys"}
          </button>
          <button type="button" className="button" onClick={onQuickCancel}>Cancel</button>
        </div>
      </div>
    );
  }
  // Nothing selected is the board at rest: the bar appears only once there is a selection, or while taps select (23#chrome-recedes).
  if (count === 0 && !selectMode) return null;
  const choose = (act: () => void, close?: () => void) => () => {
    act();
    close?.();
  };
  const actions = (close?: () => void) => (
    <div className="selection-bar" role="group" aria-label="Key selection">
      <p className="selection-count" aria-live="polite" data-empty={count === 0}>
        {count === 0
          ? selectMode
            ? "Tap keys to select them."
            : "Shift-click keys to select several."
          : `${count} ${count === 1 ? "key" : "keys"} selected on ${layerName}`}
      </p>
      <div className="selection-actions">
        {count === 0 ? null : (
          <>
            {/* A disabled control says why beside it, not only in a title that touch and keyboard users never see (R5-12). */}
            <button type="button" data-menu-item className="button" disabled={count < 2} aria-describedby={count < 2 ? "combo-why" : undefined} title={count < 2 ? undefined : "Press these keys together to send something else"} onClick={choose(onCombo, close)}>
              <Spline size={14} aria-hidden="true" />
              Make a combo
            </button>
            {count < 2 ? <span id="combo-why" className="selection-why">Select a second key to make a combo</span> : null}
            <button type="button" data-menu-item className="button" title="Type keys to give them to the selected keys in order" onClick={choose(onQuickStart, close)}>
              <KeyboardIcon size={14} aria-hidden="true" />
              Type to assign
            </button>
            {onRepeat && (
              <button type="button" data-menu-item className="button" disabled={busy} aria-label="Repeat the last change" onClick={choose(onRepeat, close)}>
                <Repeat2 size={14} aria-hidden="true" />
                Repeat…
              </button>
            )}
            {onPasteHold && (
              <button type="button" data-menu-item className="button" disabled={busy} onClick={choose(onPasteHold, close)}>
                <ClipboardPaste size={14} aria-hidden="true" />
                Paste hold only…
              </button>
            )}
            {copied === null ? null : (
              <button type="button" data-menu-item className="button" disabled={busy} title={`Put ${copied} on each selected key`} onClick={choose(onPaste, close)}>
                <ClipboardPaste size={14} aria-hidden="true" />
                Paste {copied}
              </button>
            )}
            <button type="button" data-menu-item className="button" onClick={choose(onClear, close)}>
              <X size={14} aria-hidden="true" />
              Clear
            </button>
          </>
        )}
        <button type="button" data-menu-item className="toggle-button" aria-pressed={selectMode} title="Tapping a key selects it instead of opening it" onClick={choose(() => onSelectMode(!selectMode), close)}>
          <MousePointerClick size={14} aria-hidden="true" />
          Select keys
        </button>
      </div>
    </div>
  );
  if (!compact) return actions();
  const summary = count ? `${count} selected` : "Select keys";
  return (
    <div className="selection-menu">
      <Menu label={`${summary} on ${layerName}`} align="end" popupRole="dialog" triggerClassName="selection-trigger"
        trigger={<>{summary}<ChevronDown size={13} aria-hidden="true" /></>}>
        {actions}
      </Menu>
    </div>
  );
}
