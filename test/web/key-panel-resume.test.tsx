import { expect, test } from "bun:test";
import { createRef } from "react";
import { draftFromBinding } from "../../src/web/editor/draft.ts";
import type { PanelSnapshot } from "../../src/web/editor/parked-drafts.ts";
import { KeyPanel, type KeyPanelHandle } from "../../src/web/panel/KeyPanel.tsx";
import { act, button, mount, setUpDom, type } from "../helpers/dom.tsx";
import { loadFixture } from "../server/fixture.ts";

await setUpDom();

async function editKey() {
  const { document: layout, board } = await loadFixture();
  layout.holdTapProfiles.push({ id: "deliberate", name: "Deliberate", firmware: "qmk", options: { tapping_term: 230 } });
  const handle = createRef<KeyPanelHandle>();
  const render = (resume: PanelSnapshot) => <KeyPanel
    token="test" layoutRef="sample" revisionId="one" board={board} layout={layout}
    layerId="base" position={16} finger={undefined} homeRow={false} advanced={false} autoFocus={true}
    blocked={false} onDraft={() => {}} resume={resume} handle={handle} placements={[]} placing={null}
    onPlace={() => {}} onUnplace={() => {}} onClose={() => {}} onApplied={async () => {}}
    onTuned={async () => {}} onStale={() => {}} onShowLayer={() => {}}
  />;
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
