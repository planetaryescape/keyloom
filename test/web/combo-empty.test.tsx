// An empty combo list offers New combo where the page can start one, instead of only describing the shift-click (R3-23).
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ComboEditor, ComboList } from "../../src/web/combos/ComboPane.tsx";
import { key, tiny } from "../helpers/tiny.ts";

const empty = tiny({ combos: [] });
const noop = () => {};

test("with a way to start one, the empty list has a New combo button", () => {
  const html = renderToStaticMarkup(<ComboList layout={empty} onOpen={noop} onHover={noop} onClose={noop} onNew={noop} />);
  expect(html).toContain("New combo");
  expect(html).toContain("click its keys on the board");
});

test("saved combos have a path to add another and show the labels on a layer where the combo works", () => {
  const combo = { ...tiny().combos[0]!, positions: [0, 3], output: key("ESCAPE"), layerIds: ["num"] };
  const html = renderToStaticMarkup(<ComboList layout={tiny({ combos: [combo] })} layerId="base" onOpen={noop} onHover={noop}
    onClose={noop} onNew={noop} recent={{ combo, note: <span>Saved here</span> }} />);
  expect(html).toContain("New combo");
  expect(html).toContain("1 and 4 together send Esc · Numbers");
  expect(html.match(/Saved here/g)).toHaveLength(1);
  expect(html).toContain('role="status"');
});

test("without one, it keeps the shift-click steps and no button that does nothing", () => {
  const html = renderToStaticMarkup(<ComboList layout={empty} onOpen={noop} onHover={noop} onClose={noop} />);
  expect(html).not.toContain("New combo");
  expect(html).toContain("Shift-click two or more keys");
});

function choosing(positions: number[]) {
  const draft = { id: "c1", isNew: true, name: "", positions, layerIds: "all" as const, output: key("ESCAPE"), timeoutMs: undefined };
  return renderToStaticMarkup(
    <ComboEditor token="t" layoutRef="lay" revisionId="rev" layout={empty} layerId="base" draft={draft} onDraft={noop} picking onPicking={noop} onBack={noop} onApplied={async () => {}} onStale={noop} />,
  );
}

test("each key can be removed by name while editing a two-key combo", () => {
  const html = choosing([0, 1]);
  expect(html).toContain('aria-label="Remove A"');
  expect(html).toContain('aria-label="Remove B"');
  expect(html).toContain("Done choosing keys");
  expect(html).not.toContain('class="combo-space"');
  expect(html).toContain('aria-label="Change what the keys send, now Esc"');
});

test("an unfinished pair shows every empty space and cannot be saved", () => {
  for (const positions of [[], [1]]) {
    const html = choosing(positions);
    expect(html.match(/class="combo-space"/g)).toHaveLength(2 - positions.length);
    expect(html).toContain(positions.length ? "Choose one more key on the board." : "Choose two keys on the board.");
    expect(html).not.toContain("Done choosing keys");
    expect(html).toMatch(/class="card-apply"[^>]*disabled/);
  }
});
