import { beforeEach, describe, expect, test } from "bun:test";
import { type ApplyRequest, LayoutDetailSchema } from "../../src/api/http.ts";
import type { ChangeOp } from "../../src/layout/change.ts";
import { reachedLayer } from "../../src/web/light/layer-light.ts";
import { swapOps } from "../../src/web/editor/move-ops.ts";
import sample from "../src/generated/try.json";
import { Library, answerRequests } from "../src/try/library.ts";

const start = LayoutDetailSchema.pick({ document: true, board: true, geometry: true }).parse(sample);
let library: Library;
let page: typeof fetch;
let outside: string[];

beforeEach(() => {
  library = new Library(start);
  outside = [];
  page = answerRequests(library, Object.assign(async (input: RequestInfo | URL) => {
    outside.push(String(input));
    return new Response("outside");
  }, { preconnect: () => undefined }));
});

const bindings = (layer = 0) => library.read().document.layers[layer]?.bindings ?? [];
const slot = (position: number, layer = 0) => ({ layerId: library.read().document.layers[layer]?.id ?? "", position });
const swap = (a: number, b: number): ChangeOp[] => swapOps(library.read().document, slot(a), slot(b)) ?? [];
const post = (action: string, body: Partial<ApplyRequest>) => page(`/api/layouts/try/${action}`, { method: "POST", body: JSON.stringify(body) });
const apply = (ops: ChangeOp[], baseRevisionId = library.read().revision.id) => post("apply", { baseRevisionId, ops, summary: "A change" });

describe("the editor on the landing page", () => {
  test("a change lands, can be undone, and can be put back", async () => {
    const [before, other] = [bindings()[28], bindings()[29]];
    expect(before).not.toEqual(other);
    expect((await apply(swap(28, 29))).status).toBe(200);
    expect([bindings()[28], bindings()[29]]).toEqual([other, before]);
    library.step(-1);
    expect(bindings()).toEqual(start.document.layers[0]?.bindings ?? []);
    expect(library.canRedo).toBe(true);
    library.step(1);
    expect(bindings()[28]).toEqual(other);
  });

  test("a new change after an undo drops the one that was undone", async () => {
    await apply(swap(28, 29));
    library.step(-1);
    await apply(swap(30, 31));
    expect(library.canRedo).toBe(false);
    expect(bindings()[28]).toEqual(start.document.layers[0]?.bindings[28]);
  });

  test("the app's validator refuses a change that leaves a layer with no way in", async () => {
    const layers = library.read().document.layers;
    const target = layers[4]?.id ?? "";
    const ops = layers.flatMap((layer) => layer.bindings.flatMap((binding, position): ChangeOp[] => (
      reachedLayer(binding, library.read().document) === target ? [{ op: "setBinding", at: { layerId: layer.id, position }, binding: { kind: "none" } }] : [])));
    expect(ops.length).toBeGreaterThan(0);
    const answer = await apply(ops);
    expect(answer.status).toBe(409);
    const { validation } = await answer.json();
    expect(validation.errors.map((error: { code: string }) => error.code)).toContain("layer_unreachable");
    expect(library.read().document).toEqual(start.document);
  });

  test("a change made against an older version is refused", async () => {
    const old = library.read().revision.id;
    const ops = swap(28, 29);
    await apply(ops);
    expect((await apply(ops, old)).status).toBe(409);
  });

  test("the app's requests are answered on the page and never sent", async () => {
    expect((await post("check", { baseRevisionId: library.read().revision.id, ops: swap(28, 29) })).status).toBe(200);
    expect((await post("flash", {})).status).toBe(404);
    expect((await page("/api/settings")).status).toBe(404);
    expect(outside).toEqual([]);
    await page("/fonts/a.woff2");
    expect(outside).toEqual(["/fonts/a.woff2"]);
  });
});
