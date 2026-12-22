import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FINGERS, around, fingerLine, rounded, strung } from "../src/keyboard/bundle.ts";
import type { Dot } from "../src/keyboard/types.ts";

const css = readFileSync(join(import.meta.dir, "../src/styles/site.css"), "utf8");
const pairs = (body: string, side: number) => Object.fromEntries([...body.matchAll(/--(\w+): light-dark\((#\w{6}), (#\w{6})\)/g)].map((pair) => [pair[1] ?? "", pair[side] ?? ""]));
const lines = /\[data-way\] \{([^}]*)\}/.exec(css)?.[1] ?? "";
const ways = [...css.matchAll(/\[data-way="(\w+)"\] \{([^}]*)\}/g)].flatMap(([, way = "", body = ""]) => [1, 2].map((theme) => (
  { way: `${way} ${theme === 1 ? "light" : "dark"}`, colours: pairs(lines + body, theme + 1) })));

const light = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a = "", b = "") => {
  const [high = 0, low = 0] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

describe("the colourways", () => {
  test("the page only names colourways that exist, and the browser's toolbar matches the first", () => {
    const source = ["layouts/Site.astro", "pages/index.astro", "pages/404.astro"].map((file) => readFileSync(join(import.meta.dir, "../src", file), "utf8")).join("\n");
    const known = ways.map(({ way }) => way.split(" ")[0]);
    expect([...source.matchAll(/data-way="(\w+)"/g)].map(([, name]) => name).filter((name) => !known.includes(name))).toEqual([]);
    const toolbar = Object.fromEntries([...source.matchAll(/theme-color" content="(#\w{6})" media="\(prefers-color-scheme: (\w+)\)"/g)].map(([, colour = "", theme = ""]) => [`stone ${theme}`, colour]));
    expect(toolbar).toEqual(Object.fromEntries(ways.filter(({ way }) => way.startsWith("stone")).map(({ way, colours }) => [way, colours.paper ?? ""])));
  });

  test("there are four, each in light and dark", () => expect(ways.map(({ way }) => way)).toHaveLength(8));

  test.each(ways)("$way: words read at 7:1 and every finger's line at 3:1", ({ colours }) => {
    expect(contrast(colours.ink, colours.paper)).toBeGreaterThan(7);
    const weak = ["pinky", "ring", "middle", "index", "thumb"].filter((finger) => contrast(colours[finger], colours.paper) < 3);
    expect(weak).toEqual([]);
  });
});

describe("the ten lines", () => {
  const rig = { edge: 1000, column: 800, top: -300, lane: -100, gap: 10, bend: 16 };
  const homes = FINGERS.map((_, index): Dot => [100 + index * 60, 80]);

  test("each line starts at the edge of the page and ends on its finger", () => {
    homes.forEach((tip, index) => {
      const line = fingerLine(index, tip, rig);
      expect(line).toStartWith(`M1000 ${-300 + index * 10}`);
      expect(line).toEndWith(`L${tip[0]} 80`);
    });
  });

  test("the bundle keeps its spacing round both bends", () => {
    const radii = homes.map((tip, index) => [...fingerLine(index, tip, rig).matchAll(/A(\d+)/g)].map(([, radius]) => Number(radius)));
    expect(radii.map(([first]) => first)).toEqual(FINGERS.map((_, index) => 16 + (9 - index) * 10));
    expect(radii.map(([, second]) => second)).toEqual(FINGERS.map((_, index) => 16 + index * 10));
  });

  test("bends shrink to fit when a finger reaches close to the column", () => {
    for (const [, radius] of rounded([[0, 0], [20, 0], [20, 30], [60, 30]], [40, 40]).matchAll(/A([\d.]+)/g)) expect(Number(radius)).toBeLessThanOrEqual(20);
  });

  test("a thread runs from rim to rim, and stops part way while the finger is moving", () => {
    const from = around([[0, 0], [1, 0], [1, 1], [0, 1]], 4);
    const to = around([[4, 0], [5, 0], [5, 1], [4, 1]], 4);
    expect(from).toEqual([[0, 0], [1, 0], [1, 1], [0, 1]]);
    expect(strung(from, to, 0)).toBe("M0 0L5 0M1 0L5 1M1 1L4 1M0 1L4 0");
    expect(strung(from, to, 0, 0)).toBe("M0 0L0 0M1 0L1 0M1 1L1 1M0 1L0 1");
  });
});
