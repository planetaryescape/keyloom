import { expect, test } from "bun:test";
import { createRef } from "react";
import { draftFromBinding } from "../../src/web/editor/draft.ts";
import type { PanelSnapshot } from "../../src/web/editor/parked-drafts.ts";
import { KeyPanel, type KeyPanelHandle } from "../../src/web/panel/KeyPanel.tsx";
import { act, button, mount, setUpDom, type } from "../helpers/dom.tsx";
import { loadFixture } from "../server/fixture.ts";

await setUpDom();

test("reopening an edit restores its reason and discarding it clears the next edit", async () => {
  const { document: layout, board } = await loadFixture();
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
  const input = 'input[aria-label="Why this change"]';
  await act(() => button("Add a reason")?.click());
  await type(input, "Keep the hold");
  const saved = handle.current?.snapshot();
  expect(saved).toEqual({ panel, reason: "Keep the hold" });
  if (!saved) throw new Error("missing edit");
  await root.render(null);
  await root.render(render(saved));
  expect(document.querySelector<HTMLInputElement>(input)?.value).toBe("Keep the hold");
  await act(() => button("Discard")?.click());
  expect(handle.current?.snapshot()?.reason).toBe("");
  expect(document.querySelector(input)).toBeNull();
});
