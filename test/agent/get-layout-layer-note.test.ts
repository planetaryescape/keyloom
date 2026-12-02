// PR #365 review: get_layout printed the note about layer keys' numbering even for a layout with one layer, which has no layer keys.
import { expect, test } from "bun:test";
import type { AgentPorts, LayoutSnapshot } from "../../src/agent/ports.ts";
import { getLayoutTool } from "../../src/agent/tools/get-layout.ts";
import { showBoard } from "../../src/app/boards.ts";
import { LAYER_KEY_NOTE } from "../../src/layout/render-grid.ts";
import { tinyLayout } from "../helpers/workload.ts";

const read = async (layers: number): Promise<string> => {
  const board = showBoard("zsa/moonlander");
  const bindings = board.geometry.keys.map(() => ({ kind: "key", code: "A" }) as const);
  const base = tinyLayout(bindings, layers > 1 ? bindings : undefined);
  const snapshot: LayoutSnapshot = { layoutId: "lay_1", layoutName: "one", revisionId: "rev_1", document: base, board, onKeyboard: false, archived: false };
  const tool = getLayoutTool({ snapshot: () => snapshot } as unknown as AgentPorts);
  return String(await tool.run({}));
};

test("get_layout explains layer-key numbering only when there is more than one layer", async () => {
  expect(await read(1)).not.toContain(LAYER_KEY_NOTE);
  expect(await read(2)).toContain(LAYER_KEY_NOTE);
});
