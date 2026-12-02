// PR #365 review: while a layer is renamed the strip is a group of plain buttons (D-677). A roving tab stop then left every other layer out
// of the tab order, and the tab's own label hid that a layer has keys in the proposal.
import { expect, test } from "bun:test";
import type { LayerActions } from "../../src/web/keyboard/LayerTabs.tsx";
import { LayerTabs } from "../../src/web/keyboard/LayerTabs.tsx";
import { mount, setUpDom } from "../helpers/dom.tsx";
import { tinyLayout } from "../helpers/workload.ts";

await setUpDom();

const key = { kind: "key", code: "A" } as const;
const layout = (() => {
  const base = tinyLayout([key, key, key, key], [key, key, key, key]);
  return { ...base, layers: [...base.layers, { id: "nav", name: "Nav", bindings: [key, key, key, key] }] };
})();
const done = async () => ({ ok: true }) as never;
const actions: LayerActions = {
  blockedReason: null, add: () => {}, rename: () => {}, duplicate: () => {}, move: () => {}, style: () => {}, convert: () => {}, remove: done, condition: done,
  nameFunction: (fn) => fn, openKey: () => {}, openCombo: () => null, removeTapDance: done, notify: () => {},
};
const tabs = () => [...document.querySelectorAll<HTMLButtonElement>("button.layer-tab")];

test("while one layer is renamed, every other layer's button stays in the tab order", async () => {
  await mount(<LayerTabs layout={layout} selectedId="base" onSelect={() => {}} actions={actions} renamingId="base" onRenaming={() => {}} />);
  expect(document.querySelector('[role="group"]')).not.toBeNull();
  expect(tabs().map((tab) => tab.getAttribute("aria-label"))).toEqual(["Symbols", "Nav"]);
  expect(tabs().map((tab) => tab.tabIndex)).toEqual([0, 0]);
});

test("outside a rename the strip keeps one tab stop, and a layer with proposal keys says so in its name", async () => {
  await mount(<LayerTabs layout={layout} selectedId="base" onSelect={() => {}} marked={new Set(["nav"])} actions={actions} renamingId={null} onRenaming={() => {}} />);
  expect(tabs().map((tab) => tab.tabIndex)).toEqual([0, -1, -1]);
  expect(tabs().map((tab) => tab.getAttribute("aria-label"))).toEqual(["Base", "Symbols", "Nav, has keys in the proposal"]);
});
