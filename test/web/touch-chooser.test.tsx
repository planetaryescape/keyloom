// D-687: on a touch screen, keys too small to tap one by one share one target, and its chooser selects the key as a direct tap would.
import { afterEach, beforeEach, expect, test } from "bun:test";
import type { KeyDescription } from "../../src/layout/describe.ts";
import { Keyboard } from "../../src/web/keyboard/Keyboard.tsx";
import { act, mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

// Drawn at 20 px a unit: the big key beside the arrows is 34 px, and the half-height arrows are 8 px tall.
const key = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, r: 0, rx: 0, ry: 0 });
const keys = [key(0, 0, 2, 2), key(2, 0, 1, 0.5), key(2, 0.5, 1, 0.5)];
const description = (tap: string, headline: string): KeyDescription => ({ kind: "key", legend: { kind: "key", tap }, headline, fields: [], steps: [], options: [], combos: [] });
const descriptions = [description("A", "Sends A"), description("↑", "Sends Up"), description("↓", "Sends Down")];

let realMatchMedia: typeof window.matchMedia;
let coarse = true;
beforeEach(() => {
  // The stage reads its padding to measure itself; with no stylesheet the document reports none at all.
  const style = document.createElement("style");
  style.textContent = ".keyboard-well { padding: 0; }";
  document.head.append(style);
  realMatchMedia = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: query === "(pointer: coarse)" ? coarse : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  window.matchMedia = realMatchMedia;
  coarse = true;
});

async function board() {
  const calls: string[] = [];
  await mount(
    <Keyboard
      keys={keys}
      hands={{ left: [0], right: [1, 2] }}
      descriptions={descriptions}
      fingers={{}}
      layerName="Layer 1"
      selected={null}
      partners={new Set()}
      comboKeys={new Set()}
      fitMin={20}
      onSelect={(index) => calls.push(`select ${index}`)}
      onHover={() => {}}
      onPress={(index, via, extend) => calls.push(`press ${index} ${via} ${extend ?? false}`)}
    />,
  );
  return calls;
}

const target = () => document.querySelector<HTMLElement>("[data-touch-group]");
const choice = (name: string) => [...document.querySelectorAll<HTMLButtonElement>(".touch-chooser button")].find((b) => b.getAttribute("aria-label")?.endsWith(name));

test("the two small keys share one target, hidden from assistive technology, and each keeps its own button", async () => {
  await board();
  expect(document.querySelectorAll("[data-touch-group]")).toHaveLength(1);
  expect(target()?.getAttribute("aria-hidden")).toBe("true");
  expect(document.querySelectorAll("button.cap")).toHaveLength(3);
});

test("tapping the target opens a chooser naming each key, top first, with focus on the first", async () => {
  await board();
  await act(async () => target()?.click());
  const buttons = [...document.querySelectorAll<HTMLButtonElement>(".touch-chooser button")];
  expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Key 2. Sends Up", "Key 3. Sends Down"]);
  expect(buttons.map((b) => b.textContent)).toEqual(["↑Sends Up", "↓Sends Down"]);
  expect(document.activeElement).toBe(buttons[0] as HTMLButtonElement);
});

test("choosing a key selects and presses it as a direct tap does, and closes the chooser", async () => {
  const calls = await board();
  await act(async () => target()?.click());
  await act(async () => choice("Sends Down")?.click());
  expect(calls.filter((call) => call.startsWith("press"))).toEqual(["press 2 pointer false"]);
  expect(calls).toContain("select 2");
  expect(calls.some((call) => call === "select 1" || call.startsWith("press 1"))).toBe(false);
  expect(document.querySelector(".touch-chooser")).toBeNull();
});

test("Escape and a tap outside close the chooser without choosing", async () => {
  const calls = await board();
  await act(async () => target()?.click());
  await act(async () => {
    document.querySelector(".touch-chooser")?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(document.querySelector(".touch-chooser")).toBeNull();
  await act(async () => target()?.click());
  await act(async () => {
    document.body.dispatchEvent(new window.PointerEvent("pointerdown", { bubbles: true }));
  });
  expect(document.querySelector(".touch-chooser")).toBeNull();
  expect(calls.filter((call) => call.startsWith("press"))).toEqual([]);
});

test("with a mouse the keys stay separate targets", async () => {
  coarse = false;
  await board();
  expect(document.querySelector("[data-touch-group]")).toBeNull();
});
