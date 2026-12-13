import { afterEach, expect, spyOn, test } from "bun:test";
import { useKeyDrag } from "../../src/web/keyboard/useKeyDrag.ts";
import { act, mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

let drops: [number, number, boolean][] = [];
let hit: ReturnType<typeof spyOn<Document, "elementFromPoint">> | undefined;

afterEach(() => {
  hit?.mockRestore();
  drops = [];
});

function Board({ scope = "base", enabled = true }: { scope?: string; enabled?: boolean }) {
  const { drag, onPointerDown, wasDrag } = useKeyDrag({ enabled, scope, onDrop: (...args) => drops.push(args) });
  return <>
    <div className="keyboard">
      <button data-key-index="0" onPointerDown={(e) => onPointerDown(e, 0)} onClick={() => { if (!wasDrag()) drops.push([0, 0, false]); }}>A</button>
      <button data-key-index="1">B</button>
      <button data-key-index="2">C</button>
      <output>{drag === null ? "idle" : `${drag.copy ? "copy" : "swap"} ${drag.over}`}</output>
    </div>
    <div className="keyboard"><button data-key-index="3">D</button></div>
  </>;
}

const key = (at: number) => document.querySelector<HTMLButtonElement>(`[data-key-index="${at}"]`)!;
const status = () => document.querySelector("output")?.textContent;
const pointer = (kind: string, x: number, extra: PointerEventInit = {}) => act(async () => {
  key(0).dispatchEvent(new PointerEvent(kind, { pointerId: 1, pointerType: "mouse", isPrimary: true, bubbles: true, clientX: x, button: 0, ...extra }));
});
const modifier = (altKey: boolean) => act(async () => {
  window.dispatchEvent(new KeyboardEvent(altKey ? "keydown" : "keyup", { key: "Alt", altKey }));
});

async function start() {
  const root = await mount(<Board />);
  hit = spyOn(document, "elementFromPoint").mockImplementation((x) => key(x / 20));
  await pointer("pointerdown", 0);
  return root;
}

test("a single move onto a key previews it, and changing Option while still changes the preview", async () => {
  await start();
  await pointer("pointermove", 20);
  expect(status()).toBe("swap 1");
  expect(key(1).dataset.drop).toBe("true");
  await modifier(true);
  expect(status()).toBe("copy 1");
  await modifier(false);
  expect(status()).toBe("swap 1");
  await pointer("pointerup", 20);
  expect(drops).toEqual([[0, 1, false]]);
  expect(key(0).dataset.dragging).toBeUndefined();
  expect(key(1).dataset.drop).toBeUndefined();
});

test("only the original pointer drops, using the previewed verb even if pointerup loses its modifier", async () => {
  await start();
  await pointer("pointermove", 20, { altKey: true });
  await pointer("pointermove", 40, { pointerId: 2 });
  await pointer("pointercancel", 20, { pointerId: 2 });
  await pointer("pointerup", 40, { pointerId: 2 });
  expect(status()).toBe("copy 1");
  await pointer("pointerup", 20);
  expect(drops).toEqual([[0, 1, true]]);
});

test("a drop cannot land on another keyboard or a key that was never previewed", async () => {
  await start();
  await pointer("pointermove", 60);
  expect(status()).toBe("swap null");
  await pointer("pointermove", 20);
  await pointer("pointerup", 40);
  expect(drops).toEqual([]);
});

for (const reason of ["escape", "blur", "cancel", "disabled", "changed layer"]) {
  test(`${reason} removes the preview and consumes the closing click, then a tap still works`, async () => {
    const { render } = await start();
    await pointer("pointermove", 20);
    if (reason === "disabled") await render(<Board enabled={false} />);
    if (reason === "changed layer") await render(<Board scope="symbols" />);
    if (reason === "cancel") await pointer("pointercancel", 0);
    if (reason === "escape") await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    if (reason === "blur") await act(async () => { window.dispatchEvent(new Event("blur")); });
    expect(status()).toBe("idle");
    expect(key(1).dataset.drop).toBeUndefined();
    await pointer("pointerup", 20);
    await act(async () => key(0).click());
    expect(drops).toEqual([]);
    await pointer("pointerdown", 0);
    await pointer("pointerup", 0);
    await act(async () => key(0).click());
    expect(drops).toEqual([[0, 0, false]]);
  });
}
