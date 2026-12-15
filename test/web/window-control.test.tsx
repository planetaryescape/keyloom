import { expect, test } from "bun:test";
import { windowDriver } from "../../src/web/window-control.ts";
import { mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

test("window actions reach React, omit secrets and reject disabled or stale targets", async () => {
  const received: string[] = [];
  await mount(<div>
    <button aria-label="Open" onClick={event => received.push(event.shiftKey ? "extend" : "open")}>Open</button>
    <input type="password" defaultValue="private-token" onChange={event => received.push(event.currentTarget.value)} />
    <button disabled>Unavailable</button>
  </div>);
  for (const el of document.querySelectorAll<HTMLElement>("button,input")) {
    el.style.visibility = "visible";
    Object.defineProperty(el, "getClientRects", { value: () => [el.getBoundingClientRect()] });
  }
  const run = windowDriver();
  const drive = (action: Parameters<typeof run>[0]) => run(action, Date.now() + 5000);
  const snapshot = await drive({ action: "inspect" });
  expect(JSON.stringify(snapshot)).not.toContain("private-token");
  expect(snapshot.controls?.map(item => item.target)).toEqual([1, 2, 3]);
  await expect(run({ action: "click", target: 1 }, Date.now() - 1)).rejects.toThrow("expired");
  expect(received).toEqual([]);
  await drive({ action: "click", target: 1, shiftKey: true });
  await drive({ action: "fill", target: 2, value: "replacement" });
  expect(received).toEqual(["extend", "replacement"]);
  await expect(drive({ action: "click", target: 3 })).rejects.toThrow("unavailable");
  await drive({ action: "inspect" });
  await expect(drive({ action: "click", target: 1 })).rejects.toThrow("unavailable");
});
