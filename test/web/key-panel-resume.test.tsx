import { expect, spyOn, test } from "bun:test";
import { createRef } from "react";
import { CheckRequestSchema } from "../../src/api/http.ts";
import { validate } from "../../src/validation/validate.ts";
import { draftFromBinding } from "../../src/web/editor/draft.ts";
import type { PlaceRequest } from "../../src/web/editor/lost-functions.ts";
import type { PanelSnapshot } from "../../src/web/editor/parked-drafts.ts";
import { KeySamples } from "../../src/web/keyboard/KeySample.tsx";
import { KeyPanel, type KeyPanelHandle } from "../../src/web/panel/KeyPanel.tsx";
import { act, button, mount, setUpDom, type } from "../helpers/dom.tsx";
import { loadFixture } from "../server/fixture.ts";

await setUpDom();

async function editKey(withHolds = false, fixture?: Awaited<ReturnType<typeof loadFixture>>) {
  const { document: layout, board, geometry } = fixture ?? await loadFixture();
  layout.holdTapProfiles.push({ id: "deliberate", name: "Deliberate", firmware: "qmk", options: { TAPPING_TERM: 230 } });
  const keys = layout.layers[0]!.bindings;
  const partner = keys.findIndex((key) => key.kind === "key" && key.code === "R");
  if (withHolds) {
    keys[16] = { kind: "holdTap", tap: { code: "Q" }, hold: { mods: ["LGUI"] }, profileId: "deliberate" };
    keys[partner] = { kind: "holdTap", tap: { code: "R" }, hold: { mods: ["LALT"] }, profileId: "deliberate" };
  }
  const handle = createRef<KeyPanelHandle>();
  const calls: (PlaceRequest | null)[] = [];
  const render = (resume: PanelSnapshot, { previewSwap = false, parked = false, placing = null }: { previewSwap?: boolean; parked?: boolean; placing?: PlaceRequest | null } = {}) => (
    <KeySamples board={board} keys={geometry.keys} lights={undefined} tone={null}>
      <KeyPanel
        token="test" layoutRef="sample" revisionId="one" board={board} layout={layout}
        layerId="base" position={16} finger={undefined} homeRow={false} advanced={false} autoFocus={true}
        blocked={false} onDraft={() => {}} resume={resume} handle={handle} placements={[]} placing={placing} previewSwap={previewSwap}
        touch={withHolds} hasDraft={({ position }) => parked && position === partner}
        onPlace={(request) => calls.push(request)} onUnplace={() => {}} onClose={() => {}} onApplied={async () => {}}
        onTuned={async () => {}} onStale={() => {}} onShowLayer={() => {}}
      />
    </KeySamples>
  );
  const source = keys[16]!;
  const panel = draftFromBinding(source.kind === "holdTap" ? { ...source, tap: { code: "R" } } : { kind: "key", code: "R" }, layout, "base");
  const root = await mount(render({ panel }));
  return { handle, panel, render, calls, root };
}

test("reopening an edit restores its reason and discarding it clears the next edit", async () => {
  const { handle, panel, render, root } = await editKey();
  const input = 'input[aria-label="Why this change"]';
  await act(() => button("Add a reason")?.click());
  await type(input, "Keep the hold");
  const saved = handle.current?.snapshot();
  expect(saved).toEqual({ panel, reason: "Keep the hold", profileTouched: false });
  if (!saved) throw new Error("missing edit");
  await root.render(null);
  await root.render(render(saved));
  expect(document.querySelector<HTMLInputElement>(input)?.value).toBe("Keep the hold");
  await act(() => button("Discard")?.click());
  expect(handle.current?.snapshot()?.reason).toBe("");
  expect(document.querySelector(input)).toBeNull();
});

test("choosing a new home for Q keeps the prompt and any problem beside Cancel move", async () => {
  const { board, document: layout } = await loadFixture();
  const validation = validate(board, layout, [{ op: "setBinding", at: { layerId: "base", position: 16 }, binding: { kind: "key", code: "R" } }]);
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(async () => Response.json({ validation }), { preconnect: globalThis.fetch.preconnect }));
  try {
    const { root, render, panel, calls } = await editKey();
    await act(async () => {
      document.activeElement?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
    await act(() => button("Move Q first")?.click());
    const request = calls[0];
    if (!request) throw new Error("Missing Q");
    await root.render(render({ panel }, { placing: request }));
    const prompt = () => document.querySelector(".lost-row[data-waiting=true]")?.textContent;
    expect(prompt()).toContain("Pick a key for Q.");
    expect(document.querySelector(".card-swap-offer")).toBeNull();
    expect(document.querySelector<HTMLButtonElement>(".card-apply")?.disabled).toBe(true);
    await root.render(render({ panel }, { placing: { ...request, problem: "This key has an unfinished edit." } }));
    expect(prompt()).toContain("This key has an unfinished edit. Pick another key for Q.");
    await act(() => button("Cancel move")?.click());
    expect(calls).toEqual([request, null]);
    await root.render(render({ panel }));
    expect(button("Move Q first")).not.toBeNull();
    expect(document.querySelector(".card-swap-offer")).not.toBeNull();
    expect(fetch.mock.calls.every(([url]) => String(url).endsWith("/check"))).toBe(true);
    await root.render(null);
  } finally {
    fetch.mockRestore();
  }
});

test.each([false, true])("Drop and Keep preserve focus and the record matches the card (holds %p)", async (withHolds) => {
  const fixture = await loadFixture();
  const { board, document: layout } = fixture;
  const saves: string[] = [];
  const reasons: string[] = [];
  const request = async (url: RequestInfo | URL, init?: RequestInit) => {
    const { ops } = CheckRequestSchema.parse(JSON.parse(String(init?.body)));
    const validation = validate(board, layout, ops);
    if (String(url).endsWith("/check")) return Response.json({ validation });
    saves.push(String(url));
    for (const op of ops) if (op.op === "dropFunction") reasons.push(op.reason);
    return Response.json({ validation, revisionId: "two", changeSetId: "saved", decisionId: null });
  };
  expect(validate(board, layout, []).errors).toEqual([]);
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(request, { preconnect: globalThis.fetch.preconnect }));
  try {
    const { root } = await editKey(withHolds, fixture);
    const card = document.querySelector(".key-card");
    const enter = (repeat = false) => act(async () => {
      document.activeElement?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, repeat }));
    });
    const choose = async (name: string) => {
      const action = button(name);
      if (!action) throw new Error(`Missing ${name}`);
      await act(async () => {
        action.focus();
        action.click();
      });
      expect(document.activeElement === card).toBe(true);
    };
    await enter();
    expect([...document.querySelectorAll(".lost-actions button")].map((button) => button.textContent)).toEqual(["Move Q first", "Drop Q"]);
    expect(document.querySelector(".lost ~ .card-slots")).not.toBeNull();
    await choose("Drop Q");
    await choose("Keep it");
    await enter();
    await choose("Drop Q");
    await enter(true);
    expect(saves).toEqual([]);
    await enter();
    expect(saves).toHaveLength(1);
    expect(saves[0]).toEndWith("/apply");
    expect(reasons).toHaveLength(1);
    if (withHolds) expect(reasons[0]).toContain("hold for Left Command");
    await root.render(null);
  } finally {
    fetch.mockRestore();
  }
});

test("a swap preview during validation keeps the draft and never submits the edit underneath it", async () => {
  const pending = Promise.withResolvers<Response>();
  const fetch = spyOn(globalThis, "fetch").mockReturnValue(pending.promise);
  try {
    const { handle, panel, render, root } = await editKey();
    const original = handle.current?.snapshot();
    await root.render(render({ panel }, { previewSwap: true }));
    const faces = document.querySelectorAll(".card-exchange .cap-tap");
    expect([...faces].map((el) => el.textContent)).toEqual(["R", "Q"]);
    const positions = document.querySelectorAll(".card-exchange .silhouette circle");
    expect([...positions].map((el) => [el.getAttribute("cx"), el.getAttribute("cy")])).toEqual([["2.5", "1.625"], ["6.5", "1.75"]]);
    expect(document.querySelector(".card-swap-offer")?.getAttribute("aria-description")).toBe("Q sends R. R sends Q.");
    const enter = () => new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    await act(async () => {
      expect(document.querySelector(".key-card")?.dispatchEvent(enter())).toBe(false);
      expect(document.querySelector(".card-swap-offer")?.dispatchEvent(enter())).toBe(true);
    });
    await root.render(render({ panel }));
    expect(document.querySelector(".card-exchange")).toBeNull();
    expect(handle.current?.snapshot()).toEqual(original);
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/apply"))).toBe(false);
    await root.render(null);
  } finally {
    fetch.mockRestore();
    pending.resolve(new Response(null, { status: 409 }));
  }
});

test("a tap preview keeps both holds in place and respects a draft on the other key", async () => {
  const { panel, render, root } = await editKey(true);
  expect(document.querySelector(".card-tools-note")?.textContent).toContain("Hold to preview");
  expect(document.querySelector(".card-swap-offer")?.getAttribute("aria-label")).toBe("Swap taps on Q and R");
  await root.render(render({ panel }, { previewSwap: true }));
  const caps = document.querySelectorAll(".card-exchange-pair[data-taps-only] > .cap");
  expect([...caps].map((cap) => cap.querySelector(".cap-tap")?.textContent)).toEqual(["R", "Q"]);
  expect(caps[0]?.querySelector(".cap-front")?.textContent).toContain("command");
  expect(caps[1]?.querySelector(".cap-front")?.textContent).toContain("option");
  await root.render(render({ panel }, { previewSwap: true, parked: true }));
  expect(document.querySelector(".card-exchange")).toBeNull();
  expect(document.querySelector(".card-swap-offer")).toBeNull();
});

test("choosing another hold after returning from Ask respects the timing the person chose", async () => {
  const { handle, render, root } = await editKey();
  const click = (selector: string) => act(() => document.querySelector<HTMLElement>(selector)?.click());
  await click(".hero-front");
  await click(".hold-choice");
  await act(() => button("Home row mods timing")?.click());
  await act(() => button("Change profile")?.click());
  await click('input[value="deliberate"]');
  const saved = handle.current?.snapshot();
  expect(saved?.panel.profileId).toBe("deliberate");
  if (!saved) throw new Error("missing hold");
  await root.render(null);
  await root.render(render(saved));
  await click(".hero-front");
  await click(".hold-choice:nth-child(2)");
  expect(handle.current?.snapshot()?.panel.holdMods).toEqual(["LALT"]);
  expect(handle.current?.snapshot()?.panel.profileId).toBe("deliberate");
  await act(() => button("Discard")?.click());
  expect(handle.current?.snapshot()?.profileTouched).toBe(false);
});
