import { expect, test } from "bun:test";
import type { ComponentProps } from "react";
import type { KeyDescription } from "../../src/layout/describe.ts";
import { Keyboard } from "../../src/web/keyboard/Keyboard.tsx";
import { act, mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

const style = document.createElement("style");
style.textContent = ".keyboard-well { padding: 0; }";
document.head.append(style);

const keys = [0, 1, 4, 5].map((x) => ({ x, y: 0, w: 1, h: 1, r: 0, rx: 0, ry: 0 }));
const hands = { left: [0, 1], right: [2, 3] };
const describeKey = (tap: string): KeyDescription => ({ kind: "key", legend: { kind: "key", tap }, headline: `Sends ${tap}`, fields: [], steps: [], options: [], combos: [] });
const board = (options: Partial<ComponentProps<typeof Keyboard>>) => (
  <Keyboard
    keys={keys}
    hands={hands}
    descriptions={["A", "S", "K", "L"].map(describeKey)}
    fingers={{}}
    layerName="Base"
    selected={0}
    partners={new Set()}
    comboKeys={new Set()}
    onSelect={() => {}}
    onPress={() => {}}
    {...options}
  />
);
const cap = (index: number) => document.querySelector<HTMLButtonElement>(`button[data-key-index="${index}"]`)!;

test("a key with the same legend uses the latest press, multi-select and hover actions", async () => {
  const calls: string[] = [];
  const { render } = await mount(board({ onPress: () => calls.push("old") }));
  const key = cap(1);
  await render(board({
    onSelect: (index) => calls.push(`select ${index}`),
    onPress: (index, via, extend) => calls.push(`${via} ${index} ${extend ?? false}`),
    onHover: (index) => calls.push(`hover ${index}`),
  }));
  await act(async () => {
    key.dispatchEvent(new PointerEvent("pointerover", { pointerType: "mouse", bubbles: true }));
    key.dispatchEvent(new PointerEvent("pointerdown", { shiftKey: true, bubbles: true }));
    key.focus();
    key.click();
    key.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    key.click();
    key.dispatchEvent(new PointerEvent("pointerout", { pointerType: "mouse", bubbles: true }));
  });
  expect(calls).toEqual(["hover 1", "pointer 1 true", "keyboard 1 false", "select 1", "pointer 1 false", "hover null"]);
});

test("the same key follows the visible hand when navigating with arrows", async () => {
  const { render } = await mount(board({ selected: 1 }));
  const key = cap(1);
  const right = () => act(async () => {
    key.focus();
    key.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  });
  await right();
  expect(document.activeElement).toBe(cap(2));
  await render(board({ selected: 1, half: "left" }));
  await right();
  expect(document.activeElement).toBe(key);
  await render(board({ selected: 1 }));
  await right();
  expect(document.activeElement).toBe(cap(2));
});

test("a draft, its delivery state and its firmware name update independently of the key position", async () => {
  const { render } = await mount(board({ current: 0 }));
  const key = cap(0);
  const descriptions = ["P", "S", "K", "L"].map(describeKey);
  await render(board({ current: 0, descriptions, pendingIndex: 0 }));
  expect(key.querySelector(".cap-tap")?.textContent).toBe("P");
  expect(key.getAttribute("aria-label")).toContain("Draft change");
  await render(board({ current: 0, descriptions, unsynced: new Set([0]) }));
  expect(key.getAttribute("aria-label")).toContain("Sync not confirmed yet");
  await render(board({ current: 0, descriptions, signal: { positions: new Set([0]), step: "confirmed" } }));
  expect(key.dataset.verified).toBe("true");
  expect(key.getAttribute("aria-label")).toContain("Verified on the keyboard");
  await render(board({ descriptions, legendOverrides: [{ tap: "KC_P" }] }));
  expect(key.querySelector(".cap-tap:not([aria-hidden])")?.textContent?.replaceAll("\u200b", "")).toBe("KC_P");
  expect(key.dataset.verified).toBeUndefined();
  await render(board({}));
  expect(key.querySelector(".cap-tap")?.textContent).toBe("A");
});
