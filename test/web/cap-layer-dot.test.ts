import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Cap } from "../../src/web/keyboard/Cap.tsx";

const print = (legend: Parameters<typeof Cap>[0]["legend"], unit: number, width: number): string =>
  renderToStaticMarkup(createElement(Cap, { tone: "layer", legend, unit, width, floorPx: 10, reach: "#3355ff" })).replace(/ style="[^"]*"/g, "");

test("a layer name too long to sit beside the dot takes its short form and keeps the dot (D-686)", () => {
  const html = print({ tap: "`", hold: "Layer 2" }, 30, 1);
  expect(html).toContain('<span class="cap-front"><i class="cap-dot" data-unlit="false"></i>L2</span>');
});

test("a cap whose front is dropped for its tap carries the dot in the top face's corner (D-686)", () => {
  const html = print({ tap: "Layer 4", hold: "hold", kind: "layer", short: "L4" }, 24, 1.25);
  expect(html).not.toContain("cap-front");
  expect(html).toContain('<span class="cap-tap" data-one-line="true">L4</span><i class="cap-dot" data-unlit="false"></i>');
});

test("a front that fits beside the dot is printed whole", () => {
  expect(print({ tap: "Layer 4", hold: "hold", kind: "layer", short: "L4" }, 40, 1.25)).toContain('<i class="cap-dot" data-unlit="false"></i>hold</span>');
});
