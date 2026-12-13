import { expect, test } from "bun:test";
import { Cap } from "../../src/web/keyboard/Cap.tsx";
import { mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

function key(previousLed: string, led: string) {
  return <Cap tone="key" legend={{ tap: "A" }} unit={40} width={1} previousLed={previousLed} led={led} rippleMs={145} />;
}

test("a second layer change restarts both light fades without replacing the key", async () => {
  const purple = "#6800ff";
  const red = "#f50a0a";
  const { render } = await mount(key(purple, red));
  const cap = document.querySelector(".cap");
  const incoming = document.querySelector(".cap-bleed[data-fade]");
  const outgoing = document.querySelector(".cap-bleed.light-out");
  expect(incoming).not.toBeNull();
  expect(outgoing).not.toBeNull();

  await render(key(purple, red));
  expect(document.querySelector(".cap-bleed[data-fade]")).toBe(incoming);
  expect(document.querySelector(".cap-bleed.light-out")).toBe(outgoing);

  await render(key(red, purple));
  expect(document.querySelector(".cap")).toBe(cap);
  expect(incoming?.isConnected).toBe(false);
  expect(outgoing?.isConnected).toBe(false);
  expect(cap?.querySelectorAll(".cap-bleed")).toHaveLength(2);
  expect(cap?.querySelector<HTMLElement>(".light-out")?.style.getPropertyValue("--led")).toBe(red);
});
