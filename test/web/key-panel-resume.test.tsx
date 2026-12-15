import { expect, spyOn, test } from "bun:test";
import { createRef } from "react";
import { draftFromBinding } from "../../src/web/editor/draft.ts";
import type { PanelSnapshot } from "../../src/web/editor/parked-drafts.ts";
import { KeySamples } from "../../src/web/keyboard/KeySample.tsx";
import { KeyPanel, type KeyPanelHandle } from "../../src/web/panel/KeyPanel.tsx";
import { act, button, mount, setUpDom, type } from "../helpers/dom.tsx";
import { loadFixture } from "../server/fixture.ts";

await setUpDom();

async function editKey() {
  const { document: layout, board, geometry } = await loadFixture();
  layout.holdTapProfiles.push({ id: "deliberate", name: "Deliberate", firmware: "qmk", options: { tapping_term: 230 } });
  const handle = createRef<KeyPanelHandle>();
  const render = (resume: PanelSnapshot, previewSwap = false) => (
    <KeySamples board={board} keys={geometry.keys} lights={undefined} tone={null}>
      <KeyPanel
        token="test" layoutRef="sample" revisionId="one" board={board} layout={layout}
        layerId="base" position={16} finger={undefined} homeRow={false} advanced={false} autoFocus={true}
        blocked={false} onDraft={() => {}} resume={resume} handle={handle} placements={[]} placing={null} previewSwap={previewSwap}
        onPlace={() => {}} onUnplace={() => {}} onClose={() => {}} onApplied={async () => {}}
        onTuned={async () => {}} onStale={() => {}} onShowLayer={() => {}}
      />
    </KeySamples>
  );
  const panel = draftFromBinding({ kind: "key", code: "R" }, layout, "base");
  const root = await mount(render({ panel }));
  return { handle, panel, render, root };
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

test("a swap preview during validation keeps the draft and never submits the edit underneath it", async () => {
  const pending = Promise.withResolvers<Response>();
  const fetch = spyOn(globalThis, "fetch").mockReturnValue(pending.promise);
  try {
    const { handle, panel, render, root } = await editKey();
    const original = handle.current?.snapshot();
    await root.render(render({ panel }, true));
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
