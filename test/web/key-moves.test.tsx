// R6-16: Swap, Copy and Paste say why they are off in a line, not only in a tooltip, and Paste with nothing copied stays pressable.
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { KEY_MOVES_BLOCKED, KeyMoves } from "../../src/web/panel/KeyMoves.tsx";

const moves = (blockedReason: string | null, copied: string | null) =>
  renderToStaticMarkup(<KeyMoves onSwap={() => {}} onCopy={() => {}} copied={copied} pasteTargets={1} onPaste={() => {}} blockedReason={blockedReason} />);

test("every action keeps its visible name and says why it is unavailable during an edit", () => {
  const html = moves(KEY_MOVES_BLOCKED, "Esc");
  for (const verb of ["Swap", "Copy", "Paste"]) expect(html).toContain(`>${verb}</button>`);
  expect(html.split(KEY_MOVES_BLOCKED)).toHaveLength(4);
  expect(moves(KEY_MOVES_BLOCKED, "Esc").match(/disabled=""/g)).toHaveLength(3);
});

test("Paste with nothing copied stays pressable, so pressing it can say to copy a key first", () => {
  expect(moves(null, null)).not.toContain('disabled=""');
  expect(moves(null, "Esc")).toContain('aria-label="Paste Esc on this key (⌘V)"');
  expect(moves(null, "Esc")).toContain('data-ready="true"');
});
