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
  const node = () => (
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
    />
  );
  const { render } = await mount(node());
  return Object.assign(calls, { rerender: () => render(node()) });
}

const target = () => document.querySelector<HTMLElement>("[data-touch-group]");
const pointer = (type: string, at: EventTarget | null = target()) => at?.dispatchEvent(new window.PointerEvent(type === "over" ? "pointerover" : "pointerdown", { bubbles: true, pointerType: type === "over" ? "mouse" : type }));
const tap = async (type = "touch") => act(async () => {
  pointer(type);
  target()?.click();
});
const choice = (name: string) => [...document.querySelectorAll<HTMLButtonElement>(".touch-chooser button")].find((b) => b.getAttribute("aria-label")?.endsWith(name));

test("the two small keys share one target, hidden from assistive technology, and each keeps its own button", async () => {
  await board();
  expect(document.querySelectorAll("[data-touch-group]")).toHaveLength(1);
  expect(target()?.getAttribute("aria-hidden")).toBe("true");
  expect(document.querySelectorAll("button.cap")).toHaveLength(3);
});

test("tapping the target opens a chooser naming each key, top first, with focus on the first", async () => {
  await board();
  await tap();
  const buttons = [...document.querySelectorAll<HTMLButtonElement>(".touch-chooser button")];
  expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Key 2. Sends Up", "Key 3. Sends Down"]);
  expect(buttons.map((b) => b.textContent)).toEqual(["↑Sends Up", "↓Sends Down"]);
  expect(document.activeElement === buttons[0]).toBe(true);
});

test("a small keyboard opens a close-up of the actual keys and waits for a second tap", async () => {
  const block = Array.from({ length: 8 }, (_, i) => key(i % 4, Math.floor(i / 4), 1, 1));
  const calls: number[] = [];
  await mount(<Keyboard
    keys={block}
    hands={{ left: block.map((_, i) => i), right: [] }}
    descriptions={block.map((_, i) => description(String(i), `Sends ${i}`))}
    fingers={{}}
    layerName="Base"
    selected={null}
    partners={new Set()}
    comboKeys={new Set()}
    fitMin={20}
    onSelect={() => {}}
    onHover={() => {}}
    onPress={(i) => calls.push(i)}
  />);
  await tap();
  expect(calls).toEqual([]);
  expect(document.querySelectorAll(".touch-chooser .cap")).toHaveLength(8);
  const first = choice("Sends 0")!;
  const across = choice("Sends 1")!;
  const below = choice("Sends 4")!;
  expect(parseFloat(first.style.width)).toBeGreaterThanOrEqual(44);
  expect(first.style.top).toBe(across.style.top);
  expect(first.style.left).toBe(below.style.left);
  expect(parseFloat(first.style.top)).toBeLessThan(parseFloat(below.style.top));
  expect(parseFloat(first.style.left)).toBeLessThan(parseFloat(across.style.left));
  first.focus();
  await act(async () => { first.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
  expect(document.activeElement === across).toBe(true);
  expect(calls).toEqual([]);
  await act(async () => below.click());
  expect(calls).toEqual([4]);
  expect(document.querySelector(".touch-chooser")).toBeNull();
});

test("choosing a key selects and presses it as a direct tap does, and closes the chooser", async () => {
  const calls = await board();
  await tap();
  await act(async () => choice("Sends Down")?.click());
  expect(calls.filter((call) => call.startsWith("press"))).toEqual(["press 2 pointer false"]);
  expect(calls).toContain("select 2");
  expect(calls.some((call) => call === "select 1" || call.startsWith("press 1"))).toBe(false);
  expect(document.querySelector(".touch-chooser")).toBeNull();
});

test("Escape and a tap outside close the chooser without choosing", async () => {
  const calls = await board();
  await tap();
  await act(async () => {
    document.querySelector(".touch-chooser")?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(document.querySelector(".touch-chooser")).toBeNull();
  await tap();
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

test("the chooser keeps focus on the key the person reached when the board draws again", async () => {
  const calls = await board();
  await tap();
  choice("Sends Down")?.focus();
  await calls.rerender();
  expect(document.activeElement === choice("Sends Down")).toBe(true);
});

test("Escape puts focus back on the first key of the group when nothing else held it", async () => {
  await board();
  await tap();
  await act(async () => {
    document.querySelector(".touch-chooser")?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(document.activeElement === document.querySelector('[data-key-index="1"]')).toBe(true);
});

test("a pen opens the chooser as a finger does", async () => {
  await board();
  await tap("pen");
  expect(document.querySelector(".touch-chooser")).not.toBeNull();
});

test("the first touch after a mouse hover lands on a key and clicks the restored group", async () => {
  const calls = await board();
  const cap = document.querySelector<HTMLButtonElement>('[data-key-index="2"]')!;
  await act(async () => pointer("over"));
  expect(target()?.dataset.mouseOver).toBe("true");
  await act(async () => pointer("touch", cap));
  expect(target()?.dataset.mouseOver).toBe("false");
  await act(async () => cap.dispatchEvent(new window.PointerEvent("pointerup", { bubbles: true, pointerType: "touch" })));
  expect(document.querySelector(".touch-chooser")).toBeNull();
  await act(async () => target()?.dispatchEvent(new window.PointerEvent("click", { bubbles: true, pointerType: "touch" })));
  expect(document.querySelector(".touch-chooser")).not.toBeNull();
  expect(calls.filter((call) => call.startsWith("press"))).toEqual([]);
});

test("a mouse on a touch screen passes through the shared target to each key, and a finger brings the target back", async () => {
  const calls = await board();
  await act(async () => pointer("over"));
  expect(target()?.dataset.mouseOver).toBe("true");
  await tap("mouse");
  expect(document.querySelector(".touch-chooser")).toBeNull();
  await act(async () => document.querySelector<HTMLButtonElement>('[data-key-index="2"]')?.click());
  expect(calls.filter((call) => call.startsWith("press"))).toEqual(["press 2 pointer false"]);
  await act(async () => pointer("touch", document.body));
  expect(target()?.dataset.mouseOver).toBe("false");
  await tap();
  expect(document.querySelector(".touch-chooser")).not.toBeNull();
});
