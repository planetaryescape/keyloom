import { ArrowLeftRight, ClipboardPaste, Copy } from "lucide-react";

interface Props {
  onSwap: () => void;
  onCopy: () => void;
  copied: string | null;
  pasteTargets: number;
  onPaste: () => void;
  onPasteHold?: (() => void) | undefined;
  blockedReason: string | null;
}

export const KEY_MOVES_BLOCKED = "Save or discard to swap, copy, paste or undo.";

export function KeyMoves({ onSwap, onCopy, copied, pasteTargets, onPaste, onPasteHold, blockedReason }: Props) {
  const disabled = blockedReason !== null;
  const pasteWords = copied === null ? "Paste. Copy a key first" : `Paste ${copied} on ${pasteTargets === 1 ? "this key" : `${pasteTargets} keys`} (⌘V)`;
  return (
    <div className="card-moves" role="group" aria-label="Move or copy this key">
      <button type="button" className="card-icon" aria-label="Swap with a key on any layer" title={blockedReason ?? "Swap with a key on any layer (⌥S)"} disabled={disabled} onClick={onSwap}>
        <ArrowLeftRight size={15} aria-hidden="true" />Swap
      </button>
      <button type="button" className="card-icon" aria-label="Copy this key" title={blockedReason ?? "Copy this key (⌘C)"} disabled={disabled} onClick={onCopy}>
        <Copy size={15} aria-hidden="true" />Copy
      </button>
      <button type="button" className="card-icon" data-ready={copied !== null && !disabled} aria-label={pasteWords} title={blockedReason ?? pasteWords} disabled={disabled} onClick={onPaste}>
        <ClipboardPaste size={15} aria-hidden="true" />Paste
      </button>
      {onPasteHold && <button type="button" className="card-icon card-paste-hold" aria-label="Paste hold only" title={blockedReason ?? "Keep the tap and preview the copied hold"} disabled={disabled} onClick={onPasteHold}>
        <ClipboardPaste size={15} aria-hidden="true" />Paste hold…
      </button>}
    </div>
  );
}
