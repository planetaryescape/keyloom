// `keyloom review` (D-340): the stored review in plain words and in JSON, and --run making the head's review with a scripted model.
import { describe, expect, test } from "bun:test";
import { anthropicModel } from "../../src/agent/anthropic-model.ts";
import { runCli } from "../../src/cli/main.ts";
import type { Io } from "../../src/cli/output.ts";
import { fakeAnthropic } from "../helpers/fake-anthropic.ts";
import { withoutCredentials } from "../helpers/no-credentials.ts";
import { optionOptionApp } from "../helpers/option-option.ts";
import { finished, proposeStep, savedId, submit } from "../helpers/review-world.ts";
import { reviewText } from "../../src/cli/commands/review.ts";
import { groundedWorld } from "../helpers/grounded-review.ts";
import { createReview, showReview } from "../../src/app/review.ts";

async function cli(args: string[], deps: Parameters<typeof runCli>[2] = {}) {
  let out = "";
  let err = "";
  const io: Io = { out: (t) => void (out += t), err: (t) => void (err += t), isTTY: false };
  return { code: await runCli(args, io, deps), out, err };
}

describe("keyloom review", () => {
  test("affected behavior uses key words and hides details for dismissed proposals", () => {
    const w = groundedWorld();
    try {
      createReview(w.app, w.layoutId, "manual");
      const view = showReview(w.app, w.layoutId);
      const item = { ...view.review!.items[0]!, id: "suggestion", source: "agent" as const, kind: "suggestion" as const, proposalId: "cs_fixture", dismissedAt: null };
      view.review!.items = [item];
      view.review!.behavior = [{ proposalId: "cs_fixture", status: "partial", checks: [{ name: "{key:base:1}: tap", status: "verified", reason: null }], limitations: [] }];
      const shown = reviewText(w.app, view, "Fixture");
      expect(shown).toContain("\n\nAffected behavior cs_fixture");
      expect(shown).toContain("A (left pinky");
      expect(shown).not.toContain("{key:");
      view.review!.items = [{ ...item, dismissedAt: 1 }];
      expect(reviewText(w.app, view, "Fixture")).not.toContain("Affected behavior");
    } finally { w.app.db.close(); }
  });

  test("the footer ends a model reason with one full stop, whether or not the reason has its own", () => {
    const w = groundedWorld();
    try {
      createReview(w.app, w.layoutId, "manual");
      const view = showReview(w.app, w.layoutId);
      for (const reason of ["Set a key.", "Set a key. ", "Set a key"]) {
        view.review!.ai = { ...view.review!.ai, status: "unavailable", reason };
        const footer = reviewText(w.app, view, "Fixture").split("\n").at(-1)!;
        expect(footer).toEndWith("keyloom's own look needs a model: Set a key.");
      }
    } finally { w.app.db.close(); }
  });

  test("before any review it shows local checks and says how to run a full review", async () => {
    const { dir } = await optionOptionApp();
    const r = await cli(["review", "bk", "--format", "table", "--data-dir", dir]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("Local checks of bk");
    expect(r.out).toContain("2 keys do nothing on Layer 1");
    expect(r.out).toContain("No full review yet.");
    expect(r.out).toContain("keyloom review bk --run");
    const json = JSON.parse((await cli(["review", "bk", "--json", "--data-dir", dir])).out);
    expect(json).toMatchObject({ schema_version: 1, stale: false, review: null });
    expect(json.local.revision_id).toBe(json.head_revision_id);
    expect(json.local.items[0]).toMatchObject({ source: "check", proposal_id: null });
  });

  test("--run with no model provider still gives the checks, in words, and says what is missing", async () => {
    const { dir } = await optionOptionApp();
    const r = await withoutCredentials(() => cli(["review", "bk", "--run", "--format", "table", "--data-dir", dir]));
    expect(r.code).toBe(0);
    expect(r.out).toContain("bk: 1 hint");
    expect(r.out).toContain("2 keys do nothing on Layer 1");
    expect(r.out).toContain("keyloom's own look needs a model: No model provider is set up. Set ANTHROPIC_API_KEY or OPENROUTER_API_KEY, or sign in with `codex login`.");
    expect(r.out).not.toContain("`codex login`..");
    expect(r.out).toContain("6 layers, 72 keys and 8 combos checked");
  });

  test("--run with the agent lists its suggestion with the change set to look at, and --json is the same review", async () => {
    const { dir } = await optionOptionApp();
    const fake = fakeAnthropic([
      proposeStep,
      (seen) => submit([{ kind: "suggestion", code: "empty-key-use", title: "Use an empty key", body: "{key:layer-0:33} does nothing on {layer:layer-0}.", keys: [{ layerId: "layer-0", position: 33 }], proposalId: savedId(seen.toolResults) }]),
      finished,
    ]);
    const table = await cli(["review", "bk", "--run", "--format", "table", "--data-dir", dir], { model: anthropicModel(fake.client) });
    expect(table.out).toContain("bk: 1 suggestion, 1 hint");
    expect(table.out).toMatch(/Suggestions\n {2}Change a key on Layer 1 {2}\(keyloom\)\n {4}Key 34 on Layer 1: Does nothing → Sends F17\./s);
    expect(table.out).toMatch(/Proposed change: cs_\w+\. See it with: keyloom change show cs_/);
    expect(table.out).toContain("keyloom looked it over.");

    // The second run is the stored review; the model is not asked again.
    const json = JSON.parse((await cli(["review", "bk", "--json", "--data-dir", dir], { model: anthropicModel(fake.client) })).out);
    expect(fake.requests).toHaveLength(3);
    expect(json).toMatchObject({ schema_version: 1, stale: false, review: { trigger: "manual", ai: { status: "done" }, checks: { status: "done" } } });
    expect(json.review.items.map((i: { source: string; kind: string }) => `${i.source}:${i.kind}`)).toEqual(["check:hint", "agent:suggestion"]);
    expect(json.review.items[1]).toMatchObject({ proposal_id: expect.stringMatching(/^cs_/), keys: [{ layer_id: "layer-0", position: 33 }], dismissed_at: null });
  });

  test("--force goes with --run", async () => {
    const { dir } = await optionOptionApp();
    expect((await cli(["review", "bk", "--force", "--data-dir", dir])).code).toBe(2);
  });

  test("dismiss and restore review items", async () => {
    const { dir } = await optionOptionApp();
    // Run checks first
    await withoutCredentials(() => cli(["review", "bk", "--run", "--data-dir", dir]));
    const json = JSON.parse((await cli(["review", "bk", "--json", "--data-dir", dir])).out);
    const item = json.review.items[0];
    expect(item).toBeDefined();

    // Dismiss the item
    const dis = await cli(["review", "dismiss", item.id, "--layout", "bk", "--format", "table", "--data-dir", dir]);
    expect(dis.code).toBe(0);
    expect(dis.out).toContain(`Dismissed review item ${item.id} on bk.`);

    const afterDis = JSON.parse((await cli(["review", "bk", "--json", "--data-dir", dir])).out);
    expect(afterDis.review.items.find((i: { id: string }) => i.id === item.id).dismissed_at).not.toBeNull();

    // Restore the item
    const res = await cli(["review", "restore", item.id, "--layout", "bk", "--format", "table", "--data-dir", dir]);
    expect(res.code).toBe(0);
    expect(res.out).toContain(`Restored review item ${item.id} on bk.`);

    const afterRes = JSON.parse((await cli(["review", "bk", "--json", "--data-dir", dir])).out);
    expect(afterRes.review.items.find((i: { id: string }) => i.id === item.id).dismissed_at).toBeNull();
  });
});
