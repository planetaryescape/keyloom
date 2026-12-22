import { expect, test } from "bun:test";
import { SwapButton } from "../../src/web/card/SwapButton.tsx";
import { LONG_PRESS_MS } from "../../src/web/keyboard/useKeyDrag.ts";
import { mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

async function start(tapsOnly = false) {
  const events: string[] = [];
  const root = await mount(<SwapButton
    from="Q" to="R" disabled={false} tapsOnly={tapsOnly}
    onPreview={(show) => events.push(show ? "preview" : "return")}
    onSwap={() => events.push("swap")}
  />);
  const offer = document.querySelector("button");
  if (!offer) throw new Error("missing swap button");
  const touch = (name: string, x = 0) => offer.dispatchEvent(new window.PointerEvent(name, {
    pointerId: 1, pointerType: "touch", isPrimary: true, bubbles: true, clientX: x, button: 0,
  }));
  const click = (detail = 1) => offer.dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail }));
  return { events, touch, click, root, offer };
}

test("Swap taps names the keys and explains what stays in place", async () => {
  const { offer, click, events } = await start(true);
  expect(offer.textContent).toBe("Swap taps");
  expect(offer.getAttribute("aria-label")).toBe("Swap taps on Q and R");
  expect(offer.getAttribute("aria-description")).toContain("Holds and timing stay in place.");
  click(0);
  expect(events).toEqual(["swap"]);
});

test("holding previews both keys and releasing does not swap, even when the browser sends a click", async () => {
  const { events, touch, click } = await start();
  touch("pointerdown");
  await Bun.sleep(LONG_PRESS_MS + 30);
  expect(events.at(-1)).toBe("preview");
  touch("pointerup");
  click();
  expect(events.at(-1)).toBe("return");
  expect(events).not.toContain("swap");
  touch("pointerdown");
  touch("pointerup");
  click();
  expect(events.filter((event) => event === "swap")).toHaveLength(1);
});

test("a drag and an interrupted tap cannot swap, and the next keyboard activation still can", async () => {
  const { events, touch, click } = await start();
  touch("pointerdown");
  touch("pointermove", 40);
  touch("pointerup");
  click();
  touch("pointerdown");
  touch("pointercancel");
  click();
  expect(events).not.toContain("swap");
  click(0);
  expect(events.at(-1)).toBe("swap");
});

test("leaving the key during a hold cancels the pending preview", async () => {
  const { root, events, touch } = await start();
  touch("pointerdown");
  await root.render(null);
  await Bun.sleep(LONG_PRESS_MS + 30);
  expect(events).toEqual([]);
});
