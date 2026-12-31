import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { matchingDisplay, qmkDesigns } from "../../src/boards/designs.ts";
import { candidateById } from "../../src/boards/derive/detect.ts";
import { keyboardIndex } from "../../src/boards/derive/keyboard-index.ts";
import { deriveBoard } from "../../src/boards/derive/build-board.ts";
import { KeyboardGuide, matchingModels } from "../../src/web/keyboards/KeyboardGuide.tsx";

test("the guide distinguishes a preview from a keyboard that can be added", () => {
  for (const [query, count] of [["ISO", 78], ["JIS", 79], ["Digma Defy", 70], ["Raise 2", 68]] as const) {
    const html = renderToStaticMarkup(<KeyboardGuide query={query} results={[]} onFind={() => {}} />);
    expect(html.match(/data-key-index=/g)).toHaveLength(count);
    expect(html).toContain("Preview only");
    expect(html).not.toContain("in QMK");
  }
  expect(matchingModels("MacBook")).toHaveLength(2);
  expect(matchingModels("Voyager60")).toHaveLength(0);
  expect(matchingModels("Charybdis 4x6")).toHaveLength(1);
  expect(matchingModels("Charybdis 3x5")).toHaveLength(0);
});

test("the case only fits a matching QMK target with the same physical keys in binding order", () => {
  for (const design of qmkDesigns) {
    const { keys, display, targets } = design;
    expect(matchingDisplay("qmk:ai03/voyager60_alps", keys)).toBeUndefined();
    for (const target of targets) {
      const candidate = candidateById(keyboardIndex(), target);
      if (!candidate) throw new Error(target);
      expect(matchingDisplay(target, keys.toReversed())).toBeUndefined();
      expect(matchingDisplay(target, keys.slice(1))).toBeUndefined();
      const layout = target.includes("ergodox") ? "LAYOUT_ergodox" : "LAYOUT";
      const derived = deriveBoard({ candidate, geometry: { keys, path: "keyboard.json" }, layout, homeRow: 3 });
      expect(derived.definition.display).toEqual(display);
      expect(derived.geometry.keys).toEqual(keys);
    }
  }
});
