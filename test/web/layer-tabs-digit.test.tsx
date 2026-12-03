import { expect, test } from "bun:test";
import { LayerTabs } from "../../src/web/keyboard/LayerTabs.tsx";
import { mount, setUpDom } from "../helpers/dom.tsx";
import { tinyLayout } from "../helpers/workload.ts";

await setUpDom();

const key = { kind: "key", code: "A" } as const;
const base = tinyLayout([key, key, key, key], [key, key, key, key]);
const layout = { ...base, layers: [{ ...base.layers[0]!, name: "Layer 1" }, { ...base.layers[1]!, name: "Layer 2" }, { id: "nav", name: "Nav", bindings: [key, key, key, key] }] };

test("an unnamed layer's tab doesn't repeat its number as the shortcut digit; the shortcut stays for assistive tech and the tooltip (D-686)", async () => {
  await mount(<LayerTabs layout={layout} selectedId="layer-0" onSelect={() => {}} renamingId={null} onRenaming={() => {}} />);
  const tabs = [...document.querySelectorAll<HTMLButtonElement>("button.layer-tab")];
  expect(tabs.map((tab) => tab.querySelector(".layer-tab-key")?.textContent ?? null)).toEqual([null, null, "3"]);
  expect(tabs.map((tab) => tab.getAttribute("aria-keyshortcuts"))).toEqual(["1", "2", "3"]);
  expect(tabs.map((tab) => tab.title)).toEqual(["Layer 1. Press 1 to show it.", "Layer 2. Press 2 to show it.", "Nav. Press 3 to show it."]);
});
