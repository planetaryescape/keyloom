import { expect, spyOn, test } from "bun:test";
import { validate } from "../../src/validation/validate.ts";
import { HoldCopyPreview, KeyMovePreview } from "../../src/web/chat/KeyMovePreview.tsx";
import { holdMove, moveBetween } from "../../src/web/chat/key-move.ts";
import { act, mount, setUpDom } from "../helpers/dom.tsx";
import { tiny, tinyBoard } from "../helpers/tiny.ts";

await setUpDom();

const source = { layerId: "base", position: 0 };
const dest = { layerId: "base", position: 1 };
const operation = { op: "copyHold", from: source, to: dest } as const;
const submit = () => document.querySelector<HTMLButtonElement>("button[type=submit]");

function config() {
  const layout = tiny();
  layout.layers[0]!.bindings[0] = { kind: "holdTap", tap: { code: "A" }, hold: { mods: ["LGUI"] }, profileId: "p" };
  return layout;
}

const props = { board: tinyBoard, geometry: undefined, revisionId: "one", layoutRef: "sample", token: "test", onClose: () => {} };

test("an older whole-key preview cannot enable or approve a hold copy", async () => {
  const layout = config();
  const first = Promise.withResolvers<Response>();
  const second = Promise.withResolvers<Response>();
  const fetch = spyOn(globalThis, "fetch").mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const moves: string[] = [];
  const drops: string[][] = [];
  const render = (only: boolean, stale = false) => <KeyMovePreview
    {...props}
    stale={stale} layout={layout}
    move={only ? holdMove(layout, "base", 0, 1)! : moveBetween(layout, "base", 0, 1, true)!}
    onPreviewSwap={() => moves.push("swap")} onPreviewHold={() => moves.push("hold")}
    onConfirm={(items) => drops.push([...items])}
  />;
  try {
    const root = await mount(render(false));
    const button = document.querySelector<HTMLButtonElement>(".move-hold-choice")!;
    expect(button.textContent).toContain("Left Command");
    await act(async () => button.click());
    expect(moves).toEqual(["hold"]);
    await root.render(render(true));
    expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    const result = validate(tinyBoard, layout, [operation]);
    expect(result.ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetch.mock.calls[1]?.[1]?.body))).toEqual({ baseRevisionId: "one", ops: [operation] });
    await act(async () => first.resolve(Response.json({ validation: result })));
    expect(submit()).toBeNull();
    await act(async () => second.resolve(Response.json({ validation: result })));
    expect(document.querySelector("dialog h2")?.textContent).toBe("Hold B for Left Command?");
    expect(document.querySelector(".move-term")?.textContent).toBe("200 ms");
    expect(document.querySelector(".move-preview-row")?.textContent).toContain("Tap B, hold Left Command");
    expect(submit()?.textContent).toBe("Copy hold");
    await act(async () => submit()?.click());
    expect(drops).toEqual([[]]);
    await root.render(render(true, true));
    expect(submit()).toBeNull();
    expect(document.body.textContent).toContain("The layout changed");
    await root.render(null);
  } finally {
    fetch.mockRestore();
  }
});

test("the same hold with different timing shows both terms and cancels a pending check on close", async () => {
  const layout = config();
  layout.holdTapProfiles[0]!.options.TAPPING_TERM = 220;
  layout.holdTapProfiles.push({ id: "fast", name: "Fast", firmware: "qmk", options: { TAPPING_TERM: 155 } });
  layout.layers[0]!.bindings[1] = { kind: "holdTap", tap: { code: "B" }, hold: { mods: ["LGUI"] }, profileId: "fast" };
  const fetch = spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
  try {
    const root = await mount(<HoldCopyPreview {...props} stale={false} from={source} layout={layout} targets={[dest]} onConfirm={() => {}} />);
    const row = document.querySelector(".move-preview-row")!.textContent;
    expect(row).toContain("Fast · 155 ms");
    expect(row).toContain("P · 220 ms");
    expect(row?.match(/Left Command/g)).toHaveLength(1);
    await root.render(null);
    expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  } finally {
    fetch.mockRestore();
  }
});

test("overwriting the only right Shift names the exact action and requires its own confirmation", async () => {
  const layout = config();
  layout.layers[0]!.bindings[1] = { kind: "holdTap", tap: { code: "B" }, hold: { mods: ["RSFT"] }, profileId: "p" };
  const result = validate(tinyBoard, layout, [operation]);
  expect(result.errors.map((err) => err.function)).toEqual(["mod:RSFT"]);
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ validation: result }));
  const saves: string[][] = [];
  try {
    const root = await mount(<HoldCopyPreview {...props} stale={false} from={source} layout={layout} targets={[dest]} onConfirm={(drops) => saves.push([...drops])} />);
    expect(saves).toEqual([]);
    expect(document.querySelector(".move-loss")?.textContent).toContain("the only copy of Right Shift");
    expect(submit()?.textContent).toBe("Drop Right Shift");
    expect(submit()?.classList.contains("config-danger")).toBe(true);
    await act(async () => submit()!.click());
    expect(saves).toEqual([["mod:RSFT"]]);
    await root.render(null);
  } finally {
    fetch.mockRestore();
  }
});

test("a hold that opens the only route into a layer cannot be discarded", async () => {
  const layout = config();
  const entrance = { ...dest, position: 2 };
  layout.layers[0]!.bindings[2] = { kind: "holdTap", tap: { code: "C" }, hold: { layerId: "num" }, profileId: "p" };
  const result = validate(tinyBoard, layout, [{ ...operation, to: entrance }]);
  expect(result.errors.map((err) => err.code)).toContain("layer_unreachable");
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ validation: result }));
  let saves = 0;
  try {
    const root = await mount(<HoldCopyPreview {...props} stale={false} layout={layout} from={source} targets={[entrance]} onConfirm={() => saves++} />);
    expect(document.querySelector(".move-check")?.textContent).toContain("Numbers");
    expect(submit()).toBeNull();
    await act(async () => { document.querySelector("dialog form")!.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })); });
    expect(saves).toBe(0);
    await root.render(null);
  } finally {
    fetch.mockRestore();
  }
});

test("a skipped tap dance keeps its double tap and explains why the hold cannot move", async () => {
  const layout = config();
  layout.tapDances.push({ id: "dance", name: "B twice", tap: { kind: "key", code: "B" }, doubleTap: { kind: "key", code: "E" } });
  layout.layers[0]!.bindings[1] = { kind: "tapDance", tapDanceId: "dance" };
  const root = await mount(<HoldCopyPreview {...props} stale={false} from={source} layout={layout} targets={[dest]} onConfirm={() => {}} />);
  expect(submit()).toBeNull();
  expect(document.body.textContent).toContain("Open the tap dance");
  expect(document.body.textContent).not.toContain("no tap");
  await root.render(null);
});

test("the preview shows repeated and unavailable targets before one save", async () => {
  const layout = config();
  const other = { layerId: "base", position: 3 };
  const ops = [operation, { ...operation, to: other }];
  const result = validate(tinyBoard, layout, ops);
  expect(result.ok).toBe(true);
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ validation: result }));
  let saves = 0;
  const render = (positions: number[]) => <HoldCopyPreview
    {...props} stale={false} from={source} layout={layout}
    targets={positions.map((position) => ({ layerId: "base", position }))}
    onConfirm={() => saves++}
  />;
  try {
    const root = await mount(render([0, 2]));
    expect(fetch).not.toHaveBeenCalled();
    expect(submit()).toBeNull();
    expect(document.body.textContent).toContain("No keys would change");
    await root.render(render([0, 1, 1, 2, 3]));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({ baseRevisionId: "one", ops });
    expect(document.querySelectorAll(".move-preview-row")).toHaveLength(2);
    expect(document.body.textContent).toContain("One key already");
    expect(document.body.textContent).toContain("Skipped");
    expect(submit()?.textContent).toBe("Copy to 2 keys");
    expect(saves).toBe(0);
    await act(async () => submit()?.click());
    expect(saves).toBe(1);
    await root.render(null);
  } finally {
    fetch.mockRestore();
  }
});
