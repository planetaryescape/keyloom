import { expect, test } from "bun:test";
import { TimingExample } from "../../src/web/lab/Replay.tsx";
import { mount, setUpDom } from "../helpers/dom.tsx";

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
  expect(document.body.innerHTML).not.toMatch(/NaN|Infinity/);
});
