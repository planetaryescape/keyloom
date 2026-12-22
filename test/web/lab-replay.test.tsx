import { expect, test } from "bun:test";
import { TimingExample } from "../../src/web/lab/Replay.tsx";
import { act, mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

const example = { position: 25, held: "S", next: "D", heldMs: 260, overlapMs: 110, termMs: 200 };

test("D starts 150 ms into the 260 ms hold without inventing a release time for D", async () => {
  await mount(<TimingExample example={example} />);
  const marker = document.querySelector<HTMLElement>(".lab-onset");
  expect(parseFloat(marker?.style.left ?? "")).toBeCloseTo(150 / 260 * 100);
  expect(marker?.style.width).toBe("");
  expect(document.querySelector("figcaption")?.textContent).toContain("You pressed D 150 ms into that hold and released S 110 ms later.");
  expect(document.querySelector("figcaption")?.textContent).toContain("The tap limit was 200 ms.");
});

test("a short press uses the tap limit for scale and a later key with no overlap gets no invented time", async () => {
  const { render } = await mount(<TimingExample example={{ ...example, heldMs: 40, overlapMs: 0 }} />);
  expect(document.querySelector<HTMLElement>(".lab-held")?.style.width).toBe("20%");
  expect(document.querySelector(".lab-onset")).toBeNull();
  await render(<TimingExample example={{ ...example, heldMs: 0, overlapMs: 0, termMs: null, next: null }} />);
  expect(document.querySelector(".lab-term")).toBeNull();
  expect(document.querySelector(".lab-onset")).toBeNull();
  expect(document.querySelector("figcaption")?.textContent).toBe("You held S for 0 ms.");
  expect(document.querySelector(".lab-example button")).toBeNull();
  expect(document.body.innerHTML).not.toMatch(/NaN|Infinity/);
});

test("replay restarts the two keys and the chart at the same relative times without moving focus", async () => {
  await mount(<TimingExample example={example} />);
  const button = document.querySelector<HTMLButtonElement>('button[aria-label="Replay the timing"]');
  const before = document.querySelector(".lab-timeline");
  button?.focus();
  await act(async () => button?.click());
  const after = document.querySelector<HTMLElement>(".lab-timeline");
  expect(after).not.toBe(before);
  expect(after?.querySelectorAll(".cap")).toHaveLength(2);
  expect(after?.style.getPropertyValue("--lab-duration")).toBe("1250ms");
  expect(parseFloat(after?.style.getPropertyValue("--lab-arrival") ?? "")).toBeCloseTo(1250 * 150 / 260);
  expect(document.activeElement).toBe(button);
});
