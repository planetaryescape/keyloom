import { describe, expect, test } from "bun:test";
import { unzlibSync } from "fflate";
import { hsvToHex } from "../../src/layout/colour.ts";
import type { Hsv } from "../../src/layout/schema.ts";

// A key's LED colour tints its cap (D-192). Whatever hue a person picks, the legend must stay readable on the tinted cap.
const css = await Bun.file(new URL("../../src/web/tokens.css", import.meta.url)).text();

function tokens(selector: string, cssText = css): Map<string, string> {
  const start = cssText.indexOf(selector);
  const body = cssText.slice(cssText.indexOf("{", start) + 1, cssText.indexOf("}", start));
  return new Map([...body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/g)].map((m) => [m[1] as string, m[2] as string]));
}
const wash = Number(/--led-wash:\s*(\d+)%/.exec(css)?.[1]) / 100;

const rgb = (hex: string) => [1, 3, 5].map((o) => Number.parseInt(hex.slice(o, o + 2), 16));
const luminance = (channels: number[]) => {
  const [r, g, b] = channels.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [hi, lo] = [luminance(rgb(a)), luminance(rgb(b))].sort((x, y) => y - x) as [number, number]; return (hi + 0.05) / (lo + 0.05); };
// color-mix(in srgb, led wash, cap) is a straight blend of the sRGB channels.
const mix = (led: string, cap: string) => `#${rgb(led).map((c, i) => Math.round(c * wash + (rgb(cap)[i] as number) * (1 - wash)).toString(16).padStart(2, "0")).join("")}`;

const everyColour: Hsv[] = [];
for (let h = 0; h < 256; h += 4) for (const s of [255, 128, 0]) for (const v of [255, 128]) everyColour.push([h, s, v]);

describe("a lit cap keeps its legends readable", () => {
  test("the wash is a real, small share", () => {
    expect(wash).toBeGreaterThan(0);
    expect(wash).toBeLessThanOrEqual(0.2);
  });

  test("keyboard.css tints the skirt with the token, not a fixed share", () => {
    const css = Bun.file(new URL("../../src/web/keyboard/keyboard.css", import.meta.url)).text();
    return css.then((text) => expect(text).toMatch(/color-mix\(in srgb, var\(--led\) var\(--led-wash\), var\(--skirt-lo\)\)/));
  });

  for (const [name, theme] of [["light", tokens(':root[data-theme="light"]')], ["dark", tokens(':root[data-theme="dark"]')]] as const) {
    test(`${name}: the front print keeps 4.5:1 on a skirt lit by any hue`, () => {
      const front = theme.get("front") as string;
      let worst = Number.POSITIVE_INFINITY;
      for (const skirt of ["skirt-lo", "skirt-hi"]) {
        for (const colour of everyColour) worst = Math.min(worst, ratio(front, mix(hsvToHex(colour), theme.get(skirt) as string)));
      }
      expect(worst).toBeGreaterThanOrEqual(4.5);
    });
  }
});

const surface = await Bun.file(new URL("../../src/web/keyboard/colourway.css", import.meta.url)).text();
const relief = await Bun.file(new URL("../../src/web/keyboard/key-profile.css", import.meta.url)).text();
const png = Buffer.from(await Bun.file(new URL("../../src/web/keyboard/keycap-light.png", import.meta.url)).arrayBuffer());
const width = png.readUInt32BE(16);
const height = png.readUInt32BE(20);
const pixels = unzlibSync(png.subarray(41, 41 + png.readUInt32BE(33)));

test("the key light has seven square angles in gray and alpha", () => {
  expect(height).toBe(7 * width);
  expect(png[25]).toBe(4);
  expect(pixels.length).toBe((1 + 2 * width) * height);
  expect(Array.from({ length: height }, (_, row) => pixels[(1 + 2 * width) * row]).every((filter) => filter === 0)).toBe(true);
});

function printedContrast(theme: Map<string, string>, dark: boolean) {
  const color = (token: string) => rgb(theme.get(token) as string);
  const blend = (a: number, b: number, t: number) => a + (b - a) * t;
  const tint = Number(/--print:.*?var\(--legend\) ([\d.]+)%/.exec(relief)?.[1]) / 100;
  const ink = color("front").map((v, ch) => blend(v, color("legend")[ch]!, tint));
  const worstLed = dark ? 255 : 0;
  const plastic = color("top-lo").map((v, ch) => {
    const skirt = color("skirt-lo")[ch]!;
    const mix = blend(v, skirt, 0.38);
    return dark ? blend(mix, 255, 0.047) : blend(mix, skirt, 0.29);
  });
  const inkLight = luminance(ink);
  let worst = Infinity;
  for (let row = 0; row < height; row++) {
    const y = ((row % width) + 0.5) / width;
    if (y < 0.04 || y > 0.98) continue;
    const led = wash * Math.max(0, 0.6 * (1 - y / 0.25), (y - 0.73) / 0.27);
    for (let col = 0; col < width; col++) {
      const x = (col + 0.5) / width;
      if (x < 0.04 || x > 0.96) continue;
      const offset = row * (1 + 2 * width) + 1 + 2 * col;
      const gray = pixels[offset]!;
      const alpha = pixels[offset + 1]! / 255;
      const base = luminance(plastic.map((v) => blend(blend(v, gray, alpha), worstLed, led)));
      const contrast = (inkLight + 0.05) / (base + 0.05);
      worst = Math.min(worst, dark ? contrast : 1 / contrast);
    }
  }
  return worst;
}

for (const name of ["light", "dark"]) {
  test(`small labels on ${name} keys keep 4.5:1 over every printed part of all seven angles, including opposite room colors`, () => {
    for (const sheet of [tokens(`:root[data-theme="${name}"]`), tokens(`.cap[data-caps-room="${name}"]`, surface)]) {
      expect(printedContrast(sheet, name === "dark")).toBeGreaterThanOrEqual(4.5);
    }
  });
}
