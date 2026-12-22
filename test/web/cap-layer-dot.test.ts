import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Cap } from "../../src/web/keyboard/Cap.tsx";
import { KeySample } from "../../src/web/keyboard/KeySample.tsx";
import { GAP } from "../../src/web/keyboard/canvas.ts";
import { CONDENSED_EM, textEm } from "../../src/web/keyboard/fit.ts";
import { MIN_UNIT } from "../../src/web/keyboard/useFitUnit.ts";

const print = (legend: Parameters<typeof Cap>[0]["legend"], unit: number, width: number): string =>
  renderToStaticMarkup(createElement(Cap, { tone: "layer", legend, unit, width, floorPx: 10, reach: "#3355ff" })).replace(/ style="[^"]*"/g, "");

test("a small preview keeps the whole modifier name or just the mark at the print size", () => {
  const preview = (unit: number) => renderToStaticMarkup(createElement(KeySample, {
    position: 3, tone: "key", unit, legend: { tap: ";", hold: "⌘" },
  })).match(/class="cap-front"[^>]*>([^<]*)</)?.[1] ?? "";
  expect(preview(40)).toBe("⌘");
  expect(["command", "⌘"]).toContain(preview(46));
  expect(preview(96)).toBe("⌘ command");
});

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

test("at the narrowest board units, a front keeps its dot only where the words, the gap and the 5 px dot fit the cap (D-686)", () => {
  let dotted = 0;
  for (const unit of [MIN_UNIT.preview, MIN_UNIT.phoneEdit]) {
    for (let hundredths = 100; hundredths <= 250; hundredths++) {
      for (const hold of ["Fn", "L2", "hold", "Layer 2"]) {
        const width = hundredths / 100;
        const html = renderToStaticMarkup(createElement(Cap, { tone: "layer", legend: { tap: "a", hold }, unit, width, height: 2, floorPx: 10, reach: "#3355ff" }));
        const row = /<span class="cap-front" style="font-size:([\d.]+)px"><i class="cap-dot"[^>]*><\/i>([^<]+)<\/span>/.exec(html);
        if (row === null) continue;
        dotted++;
        const words = textEm(row[2] ?? "") * CONDENSED_EM * Number(row[1]);
        expect(words + 0.05 * unit + 5).toBeLessThanOrEqual((width - GAP) * unit + 1e-6);
      }
    }
  }
  expect(dotted).toBeGreaterThan(0);
});
