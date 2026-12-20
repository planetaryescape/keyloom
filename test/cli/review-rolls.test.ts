import { expect, test } from "bun:test";
import { relative, resolve } from "node:path";
import { applyOps, getLayout, rollRepairs, StaleBaseError, undo } from "../../src/app/index.ts";
import { dismissReviewItem } from "../../src/app/review.ts";
import { runCli } from "../../src/cli/main.ts";
import { shellWord } from "../../src/cli/output.ts";
import { generateZmkSource } from "../../src/firmware/zmk/generate.ts";
import { importZmk } from "../../src/firmware/zmk/import.ts";
import type { Binding } from "../../src/layout/schema.ts";
import { homerowSameHandMods } from "../../src/validation/hold-tap-rules.ts";
import { key, tinyLayout, workloadApp } from "../helpers/workload.ts";

function travel() {
  const bindings: Binding[] = Array.from({ length: 42 }, () => key("X"));
  for (const [position, code] of [[16, "F"], [19, "J"], [22, "SEMICOLON"]] as const) {
    bindings[position] = { kind: "holdTap", profileId: "hm", tap: { code }, hold: { mods: ["LSFT"] } };
  }
  bindings[17] = key("G");
  const layout = tinyLayout(bindings);
  layout.boardId = "foostan/corne";
  layout.firmware = "zmk";
  layout.holdTapProfiles = [{ id: "hm", name: "Home", firmware: "zmk", options: { flavor: "balanced", "tapping-term-ms": 280, bindings: "&kp &kp" } }];
  return workloadApp(layout);
}

async function command(dir: string, ...args: string[]) {
  let out = "";
  let err = "";
  const code = await runCli(["review", "rolls", "workload-test", "--data-dir", dir, "--json", ...args],
    { isTTY: false, out: (s) => { out += s; }, err: (s) => { err += s; } });
  return { code, out, err };
}

test("preview is local, saving rechecks the revision, and one undo restores the exact layout", async () => {
  const { app, layoutId, revisionId, dir } = travel();
  try {
    const before = getLayout(app, layoutId).document;
    const p = await command(dir);
    expect(p.code).toBe(0);
    const { base_revision_id, previews } = JSON.parse(p.out);
    expect(base_revision_id).toBe(revisionId);
    expect(previews).toHaveLength(1);
    expect(previews[0].keys).toHaveLength(2);
    expect(previews[0].validation.ok).toBe(true);
    let table = "";
    let error = "";
    const code = await runCli(["--data-dir", relative(process.cwd(), dir), "review", "rolls", "workload-test", "--format", "table"],
      { isTTY: false, out: (s) => { table += s; }, err: (s) => { error += s; } });
    expect(code).toBe(0);
    expect(error).toBe("");
    expect(table).toContain(`keyloom --data-dir ${shellWord(resolve(dir))} review rolls ${layoutId} --finding ${previews[0].finding_id} --apply --base ${revisionId}`);
    expect((await command(dir, "--apply")).code).toBe(2);
    expect((await command(dir, "--apply", "--base", revisionId)).code).toBe(2);
    expect((await command(dir, "--apply", "--finding", previews[0].finding_id)).code).toBe(2);
    expect(getLayout(app, layoutId).revision.id).toBe(revisionId);
    expect(app.db.query("SELECT count(*) AS n FROM change_sets").get()).toEqual({ n: 0 });
    const args = ["--apply", "--base", revisionId, "--finding", previews[0].finding_id];
    const result = await command(dir, ...args);
    expect(result.code).toBe(0);
    const saved = getLayout(app, layoutId);
    expect(saved.revision.id).toBe(JSON.parse(result.out).revision_id);
    expect(saved.revision.parentId).toBe(revisionId);
    expect((await command(dir, ...args)).code).toBe(5);
    expect(JSON.parse((await command(dir)).out).previews).toHaveLength(0);
    const board = saved.board.definition;
    const source = generateZmkSource({ layout: saved.document, board, revisionId: saved.revision.id, keymapName: "travel" });
    const file = (path: string) => source.files.find((f) => f.path === path)!.content;
    const { layout } = await importZmk({ name: "travel", keymap: file("travel.keymap"), conf: file("travel.conf") }, board);
    expect(homerowSameHandMods(board, layout)).toEqual([]);
    expect(layout.layers[0]!.bindings[22]).toEqual(before.layers[0]!.bindings[22]);
    expect(layout.layers[0]!.bindings[16]).toMatchObject({ kind: "holdTap", tap: { code: "F" }, hold: { mods: ["LSFT"] } });
    const f = layout.layers[0]!.bindings[16]!;
    if (f.kind !== "holdTap") throw new Error("The F key lost its hold");
    const triggers = layout.holdTapProfiles.find((p) => p.id === f.profileId)?.options["hold-trigger-key-positions"];
    expect(triggers).toContain(19);
    expect(triggers).not.toContain(17);
    const j = layout.layers[0]!.bindings[19]!;
    if (j.kind !== "holdTap") throw new Error("The J key lost its hold");
    const right = layout.holdTapProfiles.find((p) => p.id === j.profileId)?.options["hold-trigger-key-positions"];
    expect(right).toContain(16);
    expect(right).not.toContain(20);
    undo(app, layoutId, { revisionId: saved.revision.id });
    expect(getLayout(app, layoutId).document).toEqual(before);
    for (const table of ["agent_runs", "typing_sessions", "syncs", "flashes"]) expect(app.db.query(`SELECT count(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
  } finally { app.db.close(); }
});

for (const reason of ["hidden", "new head", "different ops"] as const) {
  test(`a preview gets refused when the finding changes (${reason})`, () => {
    const { app, layoutId, revisionId } = travel();
    try {
      const fix = rollRepairs(app, getLayout(app, layoutId))[0]!;
      const input = { baseRevisionId: revisionId, ops: fix.ops, rollFindingId: fix.findingId, summary: fix.summary };
      if (reason === "hidden") dismissReviewItem(app, layoutId, fix.findingId);
      if (reason === "different ops") input.ops = input.ops.slice(0, 2);
      if (reason === "new head") applyOps(app, layoutId, { baseRevisionId: revisionId, summary: "Rename", ops: [{ op: "renameLayer", layerId: "base", name: "Type" }] });
      const head = getLayout(app, layoutId).revision.id;
      expect(() => applyOps(app, layoutId, input)).toThrow(StaleBaseError);
      expect(getLayout(app, layoutId).revision.id).toBe(head);
    } finally { app.db.close(); }
  });
}
