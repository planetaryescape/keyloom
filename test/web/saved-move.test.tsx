import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { applyOps } from "../../src/layout/apply-ops.ts";
import { SavedMove } from "../../src/web/editor/SavedMove.tsx";
import { key, tiny } from "../helpers/tiny.ts";

const a = { layerId: "base", position: 0 };
const b = { layerId: "num", position: 3 };
const controls = { point: () => {}, open: () => {} };

test("a saved swap names each key on the layer where it is now", () => {
  const swap = { op: "swapBindings", a, b } as const;
  const result = applyOps(tiny(), [swap]);
  if (!result.ok) throw new Error("Expected the swap to apply");
  const html = renderToStaticMarkup(<SavedMove keys={swap} layout={result.layout} {...controls} />);
  expect(html).toContain('aria-label="Open A on Numbers"');
  expect(html).toContain('aria-label="Open 4 on Base"');
  const undo = renderToStaticMarkup(<SavedMove keys={swap} layout={tiny()} {...controls} />);
  expect(undo).toContain('aria-label="Open A on Base"');
  expect(undo).toContain('aria-label="Open 4 on Numbers"');
});

test("a replacement only opens its destination and a timing change never claims a new binding", () => {
  const render = (code: string) => renderToStaticMarkup(<SavedMove keys={{ op: "setBinding", at: a, before: key(code) }} layout={tiny()} {...controls} />);
  const html = render("B");
  expect(html).toContain('aria-label="Changed from B"');
  expect(html).toContain('aria-label="Open A on Base"');
  expect(html.match(/<button/g)).toHaveLength(1);
  expect(render("A")).toBe("");
});
