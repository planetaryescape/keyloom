// PR #365 review: the seat (D-674) was drawn as the cap's ::before, and its selector out-ranked the review hint dot, the lab finding dot
// and the compare-with-now label, which draw there too. The seat is its own element, so the cap's ::before is left to those markers.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Cap } from "../../src/web/keyboard/Cap.tsx";

const css = readFileSync(new URL("../../src/web/keyboard/keyboard.css", import.meta.url), "utf8");
const MARKERS = ["data-then", 'data-review="hint"', 'data-lab-finding="true"'];

test("only the review, lab and compare markers draw on a cap's own ::before", () => {
  const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)]
    .flatMap((match) => (match[1] ?? "").split(","))
    .map((selector) => selector.trim())
    .filter((selector) => /(^|[\s>+~])(button)?\.cap(?![\w-])[^\s>+~]*::before$/.test(selector));
  expect(selectors.length).toBeGreaterThan(0);
  for (const selector of selectors) expect(MARKERS.some((marker) => selector.includes(marker))).toBe(true);
});

test("the seat is an element of every cap, styled under a sculpted board's caps", () => {
  const html = renderToStaticMarkup(createElement(Cap, { tone: "key", legend: { tap: "A" }, unit: 40, width: 1 }));
  expect(html).toContain('<span class="cap-seat" aria-hidden="true"></span>');
  expect(css).toMatch(/\.keyboard\[data-surface\]:not\(\[data-surface="deck"\]\) \.cap:not\(\[data-shaped="true"\]\):not\(\[data-profile="flat"\]\) > \.cap-seat \{/);
});
