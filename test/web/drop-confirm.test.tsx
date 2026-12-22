import { expect, spyOn, test } from "bun:test";
import { validate } from "../../src/validation/validate.ts";
import { DropConfirm } from "../../src/web/editor/DropConfirm.tsx";
import { act, mount, setUpDom } from "../helpers/dom.tsx";
import { tiny, tinyBoard } from "../helpers/tiny.ts";

await setUpDom();

const swap = { op: "swapBindings", a: { layerId: "base", position: 0 }, b: { layerId: "num", position: 3 } } as const;
const button = (selector: string) => document.querySelector<HTMLButtonElement>(`.drop-choice ${selector}`);

function warning() {
  const actions: string[] = [];
  const requests: { path: string; body: unknown }[] = [];
  const pending = Promise.withResolvers<Response>();
  const request = (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ path: String(url), body: JSON.parse(String(init?.body)) });
    return pending.promise;
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(request, { preconnect: globalThis.fetch.preconnect }));
  const render = (stale = false, offer = true) => <DropConfirm
    board={tinyBoard} geometry={undefined} layout={tiny()} token="test" layoutRef="daily" revisionId="before"
    swap={offer ? swap : null} stale={stale} names={["4"]} summary="Pasted A onto 4"
    onCancel={() => actions.push("cancel")} onConfirm={(choice) => actions.push(choice)}
  />;
  const resolve = () => act(async () => pending.resolve(Response.json({ validation: validate(tinyBoard, tiny(), [swap]) })));
  return { render, requests, actions, resolve, restore: () => fetch.mockRestore() };
}

test("exchanging a last copy checks both positions and waits for the person to choose", async () => {
  const edit = warning();
  try {
    await mount(edit.render());
    expect(edit.requests).toHaveLength(1);
    expect(edit.requests[0]?.path).toEndWith("/check");
    expect(edit.requests[0]?.body).toEqual({ baseRevisionId: "before", ops: [swap] });
    expect(button(".button-primary")?.disabled).toBe(true);
    expect(document.querySelectorAll(".move-preview-row")).toHaveLength(2);
    expect(document.body.textContent).toContain("Numbers");
    await edit.resolve();
    expect(edit.actions).toEqual([]);
    expect(button(".button-primary")?.disabled).toBe(false);
    await act(async () => button(".button-primary")?.click());
    expect(edit.actions).toEqual(["swap"]);
  } finally {
    edit.restore();
  }
});

test("a stale layout cannot exchange or remove a key even if the earlier check passes", async () => {
  const edit = warning();
  try {
    const dialog = await mount(edit.render());
    await dialog.render(edit.render(true));
    await edit.resolve();
    expect(button(".button-primary")).toBeNull();
    expect(button(".drop-replace")).toBeNull();
    expect(document.body.textContent).toContain("Nothing was saved");
    expect(edit.actions).toEqual([]);
  } finally {
    edit.restore();
  }
});

test("without an eligible source, replacing and cancelling stay available without an extra check", async () => {
  const edit = warning();
  try {
    await mount(edit.render(false, false));
    expect(edit.requests).toEqual([]);
    expect(button(".button-primary")).toBeNull();
    await act(async () => button(".drop-replace")?.click());
    expect(edit.actions).toEqual(["replace"]);
  } finally {
    edit.restore();
  }
});
