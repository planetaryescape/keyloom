import { expect, spyOn, test } from "bun:test";
import { validate } from "../../src/validation/validate.ts";
import { moveCap } from "../../src/web/chat/MoveKeys.tsx";
import { KeyMovePreview } from "../../src/web/chat/KeyMovePreview.tsx";
import { moveBetween, tapMove } from "../../src/web/chat/key-move.ts";
import { copyOps } from "../../src/web/editor/move-ops.ts";
import { KeySamples } from "../../src/web/keyboard/KeySample.tsx";
import { act, button, mount, setUpDom } from "../helpers/dom.tsx";
import { tiny, tinyBoard } from "../helpers/tiny.ts";

await setUpDom();

const layout = tiny();
const submit = () => document.querySelector<HTMLButtonElement>("button[type=submit]");

function preview(layerId: string, to: number, copy = true) {
  const requests: { path: string; init?: RequestInit | undefined }[] = [];
  let pending = Promise.withResolvers<Response>();
  const request = (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ path: String(url), init });
    return pending.promise;
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(request, { preconnect: globalThis.fetch.preconnect }));
  const move = moveBetween(layout, layerId, 0, to, copy)!;
  const changes: string[][] = [];
  const swaps: number[] = [];
  const render = (stale = false) => <KeyMovePreview
    board={tinyBoard} geometry={undefined} layout={layout} move={move}
    layoutRef="daily" revisionId="one" token="test" stale={stale}
    onPreviewSwap={() => swaps.push(to)} onConfirm={(drops) => changes.push([...drops])} onClose={() => {}}
  />;
  const ops = copyOps(layout, { layerId, position: 0 }, { layerId, position: to })!;
  const complete = (warning?: string) => {
    const validation = validate(tinyBoard, layout, ops);
    if (warning) validation.warnings.push({ code: "moved_pinned", message: warning });
    return act(async () => pending.resolve(Response.json({ validation })));
  };
  const interrupt = () => {
    const broken = pending;
    pending = Promise.withResolvers<Response>();
    return act(async () => broken.reject(new TypeError("offline")));
  };
  return { render, changes, swaps, requests, ops, interrupt, complete, restore: () => fetch.mockRestore() };
}

test("a copy waits for its check and names the only copy of the displaced key before one explicit choice", async () => {
  const edit = preview("num", 1);
  try {
    await mount(edit.render());
    expect(edit.requests).toHaveLength(1);
    expect(edit.requests[0]?.path).toEndWith("/check");
    expect(JSON.parse(String(edit.requests[0]?.init?.body))).toEqual({ baseRevisionId: "one", ops: edit.ops });
    expect(submit()).toBeNull();
    await act(() => document.querySelector("form")?.requestSubmit());
    expect(edit.changes).toEqual([]);
    await edit.complete();
    expect(document.querySelector(".move-loss")?.textContent).toContain("only copy of 2");
    expect(document.activeElement?.textContent).toBe("Not now");
    expect(submit()?.textContent).toBe("Drop 2");
    await act(() => submit()?.click());
    expect(edit.changes).toEqual([["key:N2"]]);
    expect(edit.requests).toHaveLength(1);
  } finally {
    edit.restore();
  }
});

test("retrying a copy keeps focus on Not now while the check runs and after it names a loss", async () => {
  const edit = preview("num", 1);
  try {
    await mount(edit.render());
    await edit.interrupt();
    const retry = document.querySelector<HTMLButtonElement>(".move-check button")!;
    expect(retry.textContent).toBe("Try again");
    retry.focus();
    await act(() => retry.click());
    expect(edit.requests).toHaveLength(2);
    expect(submit()).toBeNull();
    expect(document.activeElement?.textContent).toBe("Not now");
    await edit.complete();
    expect(submit()?.textContent).toBe("Drop 2");
    expect(document.activeElement?.textContent).toBe("Not now");
    expect(edit.changes).toEqual([]);
  } finally {
    edit.restore();
  }
});

test("asking how to keep both keys leaves the copy unapplied", async () => {
  const edit = preview("num", 1);
  try {
    await mount(edit.render());
    await edit.complete();
    await act(() => document.querySelector<HTMLButtonElement>(".move-loss button")?.click());
    expect(edit.swaps).toEqual([1]);
    expect(edit.changes).toEqual([]);
  } finally {
    edit.restore();
  }
});

test("warnings can be read without agreeing to lose the key", async () => {
  const edit = preview("num", 1);
  try {
    await mount(edit.render());
    await edit.complete("You pinned this key.");
    await act(() => document.querySelector<HTMLElement>(".move-check summary")?.click());
    expect(document.querySelector(".move-check details[open]")?.textContent).toContain("You pinned this key.");
    expect(submit()?.textContent).toBe("Drop 2");
    expect(edit.changes).toEqual([]);
  } finally {
    edit.restore();
  }
});

test("leaving a layer unreachable blocks copying even if the person might drop a key", async () => {
  const edit = preview("base", 2);
  try {
    await mount(edit.render());
    await edit.complete();
    expect(document.querySelector(".move-check")?.textContent).toContain("Numbers");
    expect(submit()).toBeNull();
    expect(edit.changes).toEqual([]);
  } finally {
    edit.restore();
  }
});

test("a copy that leaves another way to type the key can go ahead without dropping anything", async () => {
  const edit = preview("base", 1);
  try {
    await mount(edit.render());
    await edit.complete();
    expect(document.querySelector(".move-origin strong")?.textContent).toBe("A");
    expect(document.querySelector(".move-origin small")?.textContent).toMatch(/.+ · Unchanged$/);
    expect(document.querySelector(".move-origin .cap-tap")?.textContent).toBe("A");
    expect([...document.querySelectorAll(".move-preview-row .cap-tap")].map((key) => key.textContent)).toEqual(["B", "A"]);
    expect(submit()?.textContent).toBe("Copy key");
    await act(() => submit()?.click());
    expect(edit.changes).toEqual([[]]);
  } finally {
    edit.restore();
  }
});

test("a late copy check can never approve a different revision", async () => {
  const edit = preview("num", 1);
  try {
    const root = await mount(edit.render());
    await root.render(edit.render(true));
    expect(edit.requests[0]?.init?.signal?.aborted).toBe(true);
    await edit.complete();
    expect(submit()).toBeNull();
    expect(document.body.textContent).toContain("The layout changed");
    expect(edit.changes).toEqual([]);
  } finally {
    edit.restore();
  }
});

test("the swap changes the legends and leaves the red keycap and the light on their own switches", async () => {
  const edit = preview("base", 1, false);
  const board = { ...tinyBoard, display: { ...tinyBoard.display, keycaps: { 0: "red" as const } } };
  try {
    await mount(<KeySamples board={board} tone={null} keys={[]} lights={new Map([[1, "#4477ff"]])}>
      {edit.render()}
    </KeySamples>);
    const faces = [...document.querySelectorAll<HTMLElement>(".move-preview-row .cap")];
    expect(faces.map((face) => face.querySelector(".cap-tap")?.textContent)).toEqual(["A", "B", "B", "A"]);
    expect(faces.map((face) => face.dataset.keycap)).toEqual(["red", "red", undefined, undefined]);
    expect(faces.map((face) => face.style.getPropertyValue("--led"))).toEqual(["", "", "#4477ff", "#4477ff"]);
    expect(edit.requests).toEqual([]);
  } finally {
    edit.restore();
  }
});

test("Ask can preview either exchange, with the hold on the same position for taps", async () => {
  const doc = tiny();
  doc.layers[0]!.bindings[0] = { kind: "holdTap", tap: { code: "A" }, hold: { mods: ["LGUI"] }, profileId: "p" };
  const plain = moveBetween(doc, "base", 0, 1, false)!;
  const taps = tapMove(doc, "base", 0, 1)!;
  const changes: string[][] = [];
  const choices: boolean[] = [];
  const pending = Promise.withResolvers<Response>();
  const fetch = spyOn(globalThis, "fetch").mockReturnValue(pending.promise);
  const render = (move: typeof plain, stale = false) => <KeyMovePreview
    board={tinyBoard} geometry={undefined} layout={doc} move={move}
    layoutRef="daily" revisionId="one" token="test" stale={stale}
    onPreviewSwap={(only) => choices.push(only)} onConfirm={(drops) => changes.push([...drops])} onClose={() => {}}
  />;
  const rows = () => [...document.querySelectorAll(".move-preview-row p")].map((row) => row.textContent?.replace(/\s+/g, " "));
  try {
    const root = await mount(render(plain));
    expect(rows()[1]).toContain("hold Left Command");
    const tapsChoice = document.querySelector<HTMLInputElement>('input[value="swapTaps"]')!;
    const wholeChoice = document.querySelector<HTMLInputElement>('input[value="swapBindings"]')!;
    expect(wholeChoice.checked).toBe(true);
    await act(() => tapsChoice.click());
    expect(choices).toEqual([true]);
    expect(fetch).not.toHaveBeenCalled();
    await root.render(render(taps));
    expect(tapsChoice.isConnected && tapsChoice.checked).toBe(true);
    expect(document.body.textContent).toContain("Holds and timing stay in place.");
    expect(rows()[0]).toContain("Hold for Left Command");
    const fronts = document.querySelector(".move-preview-row")!.querySelectorAll(".cap-front");
    expect(fronts).toHaveLength(2);
    for (const front of fronts) expect(front.textContent).toMatch(/⌘|command/);
    expect(rows()[1]).not.toContain("hold");
    expect(submit()).toBeNull();
    const op = { op: "swapTaps", a: { layerId: "base", position: 0 }, b: { layerId: "base", position: 1 } } as const;
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]?.[0])).toEndWith("/check");
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({ baseRevisionId: "one", ops: [op] });
    await act(async () => pending.resolve(Response.json({ validation: validate(tinyBoard, doc, [op]) })));
    expect(submit()?.textContent).toBe("Swap taps");
    await act(() => wholeChoice.click());
    expect(choices).toEqual([true, false]);
    expect(changes).toEqual([]);
    await act(() => submit()?.click());
    expect(changes).toEqual([[]]);
    await root.render(render(taps, true));
    expect(submit()).toBeNull();
    expect(wholeChoice.isConnected).toBe(false);
    expect(document.body.textContent).toContain("The layout changed");
    await root.render(null);
  } finally {
    fetch.mockRestore();
  }
});

test("going back to taps requires a fresh check even if the earlier one finishes late", async () => {
  const doc = tiny();
  doc.layers[0]!.bindings[0] = { kind: "holdTap", tap: { code: "A" }, hold: { mods: ["LGUI"] }, profileId: "p" };
  const whole = moveBetween(doc, "base", 0, 1, false)!;
  const taps = tapMove(doc, "base", 0, 1)!;
  const first = Promise.withResolvers<Response>();
  const second = Promise.withResolvers<Response>();
  const fetch = spyOn(globalThis, "fetch").mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const render = (move: typeof taps) => <KeyMovePreview
    board={tinyBoard} geometry={undefined} layout={doc} move={move} token="test"
    layoutRef="daily" revisionId="one" stale={false}
    onPreviewSwap={() => {}} onConfirm={() => {}} onClose={() => {}}
  />;
  try {
    const root = await mount(render(taps));
    expect(submit()).toBeNull();
    await root.render(render(whole));
    expect(submit()?.textContent).toBe("Swap keys");
    expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    await root.render(render(taps));
    const valid = validate(tinyBoard, doc, [{ op: "swapTaps", a: { layerId: "base", position: 0 }, b: { layerId: "base", position: 1 } }]);
    await act(async () => first.resolve(Response.json({ validation: valid })));
    expect(submit()).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
    await act(async () => second.resolve(Response.json({ validation: valid })));
    expect(submit()?.textContent).toBe("Swap taps");
    await root.render(null);
  } finally {
    fetch.mockRestore();
  }
});

test("a swap keeps both actions and asks for no extra check", async () => {
  const edit = preview("base", 1, false);
  try {
    await mount(edit.render());
    expect(document.activeElement?.textContent).toBe("Swap keys");
    const repeat = new window.KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true });
    document.activeElement?.dispatchEvent(repeat);
    expect(repeat.defaultPrevented).toBe(true);
    expect(edit.changes).toEqual([]);
    await act(() => submit()?.click());
    expect(edit.changes).toEqual([[]]);
    expect(edit.requests).toEqual([]);
  } finally {
    edit.restore();
  }
});

test("the current layer uses staged light, another layer shows its saved colour and an unlit layer stays dark", async () => {
  const doc = tiny();
  doc.layers[1]!.lighting = { keys: { "0": [0, 255, 255] } };
  await mount(<KeySamples board={{ ...tinyBoard, lighting: { ledPositions: [0] } }} tone={null} keys={[]} layerId="base" lights={new Map([[0, "#4477ff"]])}>
    {moveCap(doc, 0, 0, 40)}
    {moveCap(doc, 1, 0, 40)}
    {moveCap(doc, 2, 0, 40)}
  </KeySamples>);
  const lights = [...document.querySelectorAll<HTMLElement>(".cap")].map((face) => face.style.getPropertyValue("--led"));
  expect(lights).toEqual(["#4477ff", "#ff0000", ""]);
});
