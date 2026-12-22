import { resolve } from "node:path";
import type { Command } from "commander";
import {
  type BoardReview, EmulateFailedError, PROVIDERS, type ProviderId, type ReviewItem, type ReviewView, type WorkloadDeps, ReviewEngine, UsageError, defaultAgentModel, dismissReviewItem, fixableFindings, listLayouts, restoreReviewItem, reviewWords, showReview,
  applyOps, checkChange, getLayout, reviewKeyName, rollRepairs, rollTradeoff, StaleBaseError,
} from "../../app/index.ts";
import { startAgentRun } from "../../app/agent-runs.ts";
import { formatFindingRepairRequest, REVIEW_FIX_REQUEST, REVIEW_ACTIVITIES, ReviewActivitiesSchema, workloadVerdictWords, isReviewCurrent, selectableFinding } from "../../api/review.ts";
import { followAgentRun, parseProvider, type ChatDeps } from "./chat.ts";
import { type Format, print, shellWord } from "../output.ts";
import type { CliContext } from "./context.ts";
import { untilInterrupted } from "./firmware.ts";
import { printingValidationFailure } from "./change.ts";

const itemJson = (i: ReviewItem) => ({
  id: i.id, source: i.source, kind: i.kind, severity: i.severity, code: i.code, title: i.title, body: i.body,
  keys: i.keys.map((k) => ({ layer_id: k.layerId, position: k.position })), layers: i.layers, proposal_id: i.proposalId, fixes: i.fixes, dismissed_at: i.dismissedAt,
});

const reviewJson = (r: BoardReview) => ({
  id: r.id, layout_id: r.layoutId, revision_id: r.revisionId, trigger: r.trigger, checked_at: r.checkedAt,
  checks: { status: r.checks.status, summary: r.checks.summary }, ai: r.ai,
  ...(r.workload ? { workload: r.workload } : {}),
  freshness: r.freshness, behavior: r.behavior,
  items: r.items.map(itemJson), fixed: r.fixed.map((f) => ({ ...itemJson(f), fixed_since: f.fixedSince })),
});

export const viewJson = (v: ReviewView) => ({
  layout_id: v.layoutId, head_revision_id: v.headRevisionId,
  stale: v.review !== null && !isReviewCurrent(v.review, v.headRevisionId),
  review: v.review && reviewJson(v.review),
  ...(v.local ? { local: { revision_id: v.local.revisionId, summary: v.local.summary, items: v.local.items.map(itemJson) } } : {}),
  ...(v.workloadActivities ? { workload_activities: v.workloadActivities } : {}),
  ...(v.typingEvidence ? { typing_evidence: v.typingEvidence } : {}),
  ...(v.ergonomics ? { ergonomics: v.ergonomics } : {}),
});

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const runCommand = (view: ReviewView, name: string) => `keyloom review ${/^[a-z0-9][\w.-]*$/i.test(name) ? name : view.layoutId} --run`;

const sentence = (text: string): string => text.trim().replace(/([^.!?])$/, "$1.");

const AI_WORDS: Record<BoardReview["ai"]["status"], string> = {
  pending: "keyloom's own look has not started", running: "keyloom is still looking", done: "keyloom looked it over",
  unavailable: "keyloom's own look needs a model", failed: "keyloom's own look did not finish",
};

function typingEvidenceLine(v: ReviewView): string[] {
  const t = v.typingEvidence;
  if (!t) return [];
  const base = `Typing evidence: ${count(t.misfires, "misfire")} (${count(t.errors, "total error")}) in the latest analysed session.`;
  if (!t.comparison) return ["", base];
  const scope = t.comparison.revisionChanged ? "after a layout change" : "on the same layout";
  const trend = `Compared with the earlier session (${scope}): misfires ${t.comparison.misfiresBefore} -> ${t.comparison.misfiresAfter} (${t.comparison.verdict}).`;
  return ["", `${base} ${trend}`];
}

function ergonomicsTextLines(v: ReviewView): string[] {
  const e = v.ergonomics;
  if (!e) return [];
  const pairs = e.topSameFingerPairs.length ? ` Top same-finger pairs: ${e.topSameFingerPairs.slice(0, 3).map((p) => `${p.pair} (${p.finger.replaceAll("-", " ")})`).join(", ")}.` : "";
  const layers = e.layers.map((l) => `${l.layerName} ${l.layerSharePct}%${l.source === "observed" ? ` (${l.observedPresses} recorded presses)` : ""}`).join(", ");
  return [
    "",
    `Static ergonomics (estimated): left ${e.leftHandPct}% / right ${e.rightHandPct}%, pinkies ${e.pinkyPct}%, same-finger bigrams ${e.sameFingerBigramPct}%.${pairs}`,
    ...(layers ? [`Layer usage share: ${layers}.`] : []),
  ];
}

/** The review in plain words: problems first, then suggestions, then hints; hidden items are counted, not listed. */
export function reviewText(app: Parameters<typeof reviewWords>[0], v: ReviewView, name: string): string {
  const r = v.review;
  if (v.local) {
    const { revisionId, items, summary } = v.local;
    const shown = items.filter((item) => item.dismissedAt === null);
    const words = (text: string) => reviewWords(app, { layoutId: v.layoutId, revisionId }, text);
    const hidden = items.length - shown.length;
    return [
      `Local checks of ${name} covered ${count(summary.keys, "key")} across ${count(summary.layers, "layer")}.`,
      ...shown.flatMap((item) => [`${item.kind === "problem" ? "Problem" : "Hint"} · ${words(item.title)}`, `  ${words(item.body)}`]),
      ...(!items.length ? ["No layout issues found."] : []),
      ...(hidden ? [count(hidden, "hidden finding")] : []),
      ...typingEvidenceLine(v),
      ...ergonomicsTextLines(v),
      "",
      r ? `The full review is out of date. ${r.freshness.reason ?? ""}`.trimEnd() : "No full review yet.",
      `Run a full review with ${runCommand(v, name)}`,
    ].join("\n");
  }
  if (r === null) return `No review of ${name} yet. Run ${runCommand(v, name)}`;
  const words = (t: string) => reviewWords(app, r, t);
  const shown = r.items.filter((i) => i.dismissedAt === null);
  const hidden = r.items.length - shown.length;
  const section = (title: string, kind: ReviewItem["kind"]): string[] => {
    const items = shown.filter((i) => i.kind === kind);
    return items.length === 0 ? [] : [
      "", title,
      ...items.flatMap((i) => [
        `  ${words(i.title)}${i.source === "agent" ? "  (keyloom)" : ""}`, `    ${words(i.body)}`,
        ...(i.proposalId ? [`    Proposed change: ${i.proposalId}. See it with: keyloom change show ${i.proposalId}`] : []),
      ]),
    ];
  };
  const tally = (["problem", "suggestion", "hint"] as const).flatMap((kind) => {
    const n = shown.filter((i) => i.kind === kind).length;
    return n === 0 ? [] : [count(n, kind)];
  });
  const checked = `${count(r.checks.summary.layers, "layer")}, ${count(r.checks.summary.keys, "key")} and ${count(r.checks.summary.combos, "combo")} checked`;
  return [
    `${name}: ${shown.length === 0 ? "nothing to note" : tally.join(", ")}`,
    ...(v.headRevisionId !== r.revisionId ? ["This is the review of an earlier version of the config; run it again for the latest."] : []),
    ...(r.freshness?.current === false ? [r.freshness.reason ?? "Run a fresh review."] : []),
    ...section("Problems", "problem"), ...section("Suggestions", "suggestion"), ...section("Hints", "hint"),
    ...(r.behavior ?? []).filter((e) => shown.some((i) => i.proposalId === e.proposalId)).flatMap((e) => ["", `Affected behavior ${e.proposalId}: ${e.status}`, ...e.checks.map((c) => words(`  ${c.name}: ${c.status}${c.reason ? `; ${c.reason}` : ""}`)), ...e.limitations.map(words)]),
    ...(r.workload ? ["", `Workload tests: ${r.workload.activities.join(", ")} · ${r.workload.status}`,
      ...r.workload.baseline.map((t) => `  ${t.id}: ${t.status}; ${t.physicalKeydowns ?? "?"} keydowns, peak ${t.maxSimultaneousKeys ?? "?"}`),
      ...r.workload.comparisons.flatMap((c) => [`  ${c.proposalId}: ${workloadVerdictWords[c.verdict]}${c.reason ? `; ${c.reason}` : ""}`,
        ...c.deltas.map((d) => `    ${d.id}: keydowns ${d.physicalKeydowns ?? "unknown"}, peak ${d.maxSimultaneousKeys ?? "unknown"} (candidate minus baseline)`)]),
      ...(r.workload.reason ? [r.workload.reason] : []),
      "Selected US-ANSI tasks only; not speed or comfort. Nothing applied."] : []),
    ...(r.fixed.length === 0 ? [] : ["", "Fixed since the last look", ...r.fixed.map((f) => `  ${words(f.title)}`)]),
    ...typingEvidenceLine(v),
    ...ergonomicsTextLines(v),
    "",
    `${checked}. ${sentence(`${AI_WORDS[r.ai.status]}${r.ai.reason ? `: ${r.ai.reason}` : ""}`)}${hidden > 0 ? ` ${count(hidden, "hidden item")}.` : ""}`,
  ].join("\n");
}

function resolveLayoutArg(app: Parameters<typeof listLayouts>[0], ref?: string): string {
  if (ref !== undefined) return ref;
  const layouts = listLayouts(app);
  if (layouts.length !== 1) throw new UsageError(layouts.length === 0 ? "no layouts yet; import one first" : `name a config: ${layouts.map((l) => l.name).join(", ")}`);
  return (layouts[0] as { id: string }).id;
}

export function registerReviewCommand(program: Command, ctx: CliContext, deps: ChatDeps = {}, workload?: WorkloadDeps): void {
  const review = program
    .command("review")
    .description("what keyloom found in a config: problems, suggestions and hints. --run looks again now, with the agent");

  review
    .command("show", { isDefault: true })
    .description("show the review for a config")
    .argument("[layout]", "config ID or name (optional when there is only one)")
    .option("--run", "make the review of the head now and wait for the agent's part")
    .option("--force", "with --run, run the agent again even when it already looked at this version")
    .option("--activities <ids>", `with --run, remember comma-separated workloads: ${REVIEW_ACTIVITIES.join(",")}; none disables tests (needs Docker)`)
    .option("--json", "print JSON, whatever the output format")
    .option("--provider <provider>", `model provider for the agent's look: ${PROVIDERS.join(", ")} (default: the config, then the first one with a credential)`)
    .action(async (layoutArg: string | undefined, opts: { run?: boolean; force?: boolean; activities?: string; json?: boolean; provider?: string }) => {
      if (opts.force && !opts.run) throw new UsageError("--force goes with --run");
      if (opts.activities !== undefined && !opts.run) throw new UsageError("--activities goes with --run");
      const parsed = opts.activities === undefined ? undefined : ReviewActivitiesSchema.safeParse(opts.activities === "none" ? [] : opts.activities.split(",").map((s) => s.trim()));
      if (parsed && !parsed.success) throw new UsageError(`invalid review activities: ${parsed.error.issues[0]?.message}`);
      const activities = parsed?.data;
      const provider: ProviderId | undefined = opts.provider === undefined ? undefined : parseProvider(opts.provider);
      const format: Format = opts.json ? "json" : ctx.format();
      await ctx.withApp(async (app) => {
        const ref = resolveLayoutArg(app, layoutArg);
        const engine = new ReviewEngine(app, { model: async () => deps.model ?? defaultAgentModel(app.dataDir, provider ? { provider } : {}), ...(workload ? { workload } : {}) });
        if (opts.run) {
          try {
            await untilInterrupted(async (signal) => {
              await engine.review(ref, "manual", { force: opts.force === true, ...(activities === undefined ? {} : { activities }), signal }).done;
              if (signal.aborted) throw new EmulateFailedError("The board review was cancelled.");
            });
          } finally { await engine.stop(); }
        }
        const view = engine.show(ref);
        const name = listLayouts(app).find((l) => l.id === view.layoutId)?.name ?? ref;
        print(ctx.io, format, { json: viewJson(view), table: reviewText(app, view, name), ids: (view.local ?? view.review)?.items.map((i) => i.id) ?? [] });
      });
    });

  review
    .command("rolls")
    .description("preview a local fix for accidental home-row modifiers")
    .argument("[layout]", "config ID or name")
    .option("--finding <id>", "select one of the listed hints")
    .option("--base <revision>", "the saved revision from the preview")
    .option("--apply", "save the preview as one change (requires --finding and --base)")
    .option("--json", "print JSON, whatever the output format")
    .action(async (layoutArg: string | undefined, opts: { apply?: boolean; base?: string; finding?: string; json?: boolean }) => {
      if (opts.apply && (!opts.base || !opts.finding)) throw new UsageError("Preview the change first, then use --finding <id> --apply --base <revision>.");
      const format = opts.json ? "json" : ctx.format();
      await ctx.withApp(async (app) => {
        const head = getLayout(app, resolveLayoutArg(app, layoutArg));
        const layoutId = head.layout.id;
        const baseRevisionId = head.revision.id;
        if (opts.base !== undefined && opts.base !== baseRevisionId) throw new StaleBaseError("The layout changed. Preview the fix again.");
        const fixes = rollRepairs(app, head, opts.finding);
        const first = fixes[0];
        if (opts.apply) {
          if (!first) throw new UsageError("No current home-row fix matches this preview. Check the layout again.");
          const out = await printingValidationFailure(ctx, async () => applyOps(app, layoutId, { baseRevisionId, rollFindingId: first.findingId, ops: first.ops, summary: first.summary }));
          print(ctx.io, format, {
            json: { layout_id: layoutId, revision_id: out.revisionId, change_set_id: out.changeSetId, validation: out.validation },
            table: `Saved to ${head.layout.name}. ${first.summary}.\n${out.revisionId}`, ids: [out.revisionId],
          });
          return;
        }
        const previews = fixes.map((fix) => ({
          finding_id: fix.findingId, summary: fix.summary, scope: fix.scope, tradeoff: rollTradeoff(fix),
          keys: fix.slots.map((slot) => reviewKeyName(head, slot)),
          ops: fix.ops, validation: checkChange(app, layoutId, { baseRevisionId, ops: fix.ops }),
        }));
        const dataOption = program.opts<{ dataDir?: string }>().dataDir ? ` --data-dir ${shellWord(resolve(app.dataDir))}` : "";
        const lines = previews.flatMap((p) => [
          p.summary, p.tradeoff, ...p.keys.map((key) => `  ${key}`),
          ...p.validation.errors.map((issue) => issue.plain ?? issue.message),
          ...p.validation.warnings.map((issue) => issue.plain ?? issue.message),
          ...(p.validation.ok ? [`To save this change, run keyloom${dataOption} review rolls ${shellWord(layoutId)} --finding ${shellWord(p.finding_id)} --apply --base ${shellWord(baseRevisionId)}`] : []),
        ]);
        print(ctx.io, format, {
          json: { layout_id: layoutId, base_revision_id: baseRevisionId, previews },
          ids: previews.map((p) => p.finding_id),
          table: lines.length ? lines.join("\n") : "No visible home-row hint has a local fix for this layout.",
        });
      });
    });

  review
    .command("fix")
    .description("ask for a repair to a review finding, or fix all visible findings")
    .argument("[layout]", "config ID or name (optional when there is only one)")
    .option("--json", "print JSON, whatever the output format")
    .option("--provider <provider>", `model provider for the run: ${PROVIDERS.join(", ")} (default: the config, then the first one with a credential)`)
    .option("--finding <id>", "request a repair for this visible problem or hint")
    .option("--draft", "print the scoped request without starting an agent run (requires --finding)")
    .action(async (layoutArg: string | undefined, opts: { json?: boolean; provider?: string; finding?: string; draft?: boolean }) => {
      if (opts.draft && opts.finding === undefined) throw new UsageError("--draft requires --finding");
      const provider: ProviderId | undefined = opts.provider === undefined ? undefined : parseProvider(opts.provider);
      const format: Format = opts.json ? "json" : ctx.format();
      await ctx.withApp(async (app) => {
        const ref = resolveLayoutArg(app, layoutArg);
        const view = showReview(app, ref);
        const name = listLayouts(app).find((l) => l.id === view.layoutId)?.name ?? ref;
        if (view.review === null) throw new UsageError(`no full review of ${name} yet. Run ${runCommand(view, name)}`);
        if (opts.finding !== undefined) {
          if (view.headRevisionId !== view.review.revisionId || !isReviewCurrent(view.review, view.headRevisionId)) throw new UsageError(`the review of ${name} is out of date; make a fresh review before choosing a finding`);
          const item = selectableFinding(view.review.items, opts.finding);
          if (item === undefined) throw new UsageError(`finding ${opts.finding} is missing, hidden, or is not a fixable problem or hint on ${name}`);
          const words = (text: string) => reviewWords(app, view.review!, text);
          const request = formatFindingRepairRequest({
            title: words(item.title), body: words(item.body),
            scope: [...item.layers.map((id) => words(`{layer:${id}}`)), ...item.keys.map((key) => words(`{key:${key.layerId}:${key.position}}`))],
          });
          if (opts.draft) {
            print(ctx.io, format, { json: { layout_id: view.layoutId, head_revision_id: view.headRevisionId, finding_id: item.id, request }, table: request, ids: [item.id] });
            return;
          }
          const runOptions: Parameters<typeof startAgentRun>[2] = {};
          if (deps.model !== undefined) runOptions.model = deps.model;
          if (provider !== undefined) runOptions.provider = provider;
          const run = await startAgentRun(app, { version: 1, requestId: crypto.randomUUID(), layoutRef: view.layoutId, input: { message: request } }, runOptions);
          await followAgentRun(ctx, app, run, format);
          return;
        }
        if (fixableFindings((view.local ?? view.review).items).length === 0) throw new UsageError(`${name} has nothing to fix: no problems or hints that you have not hidden`);
        // The same run and the same fixed request the review panel's Fix issues sends (D-461); the findings are read by the get_review tool.
        const run = await startAgentRun(app, { version: 1, requestId: crypto.randomUUID(), layoutRef: view.layoutId, input: { message: REVIEW_FIX_REQUEST } }, { ...(deps.model ? { model: deps.model } : {}), ...(provider ? { provider } : {}) });
        await followAgentRun(ctx, app, run, format);
      });
    });

  review
    .command("dismiss")
    .description("hide a review finding on a config")
    .argument("<id>", "item ID to dismiss")
    .option("--layout <layout>", "config ID or name (optional when there is only one)")
    .action(async (itemId: string, opts: { layout?: string }) => {
      await ctx.withApp(async (app) => {
        const ref = resolveLayoutArg(app, opts.layout);
        const view = dismissReviewItem(app, ref, itemId);
        const name = listLayouts(app).find((l) => l.id === view.layoutId)?.name ?? ref;
        print(ctx.io, ctx.format(), {
          json: viewJson(view),
          ids: [itemId],
          table: `Dismissed review item ${itemId} on ${name}.`,
        });
      });
    });

  review
    .command("restore")
    .description("restore a hidden review finding on a config")
    .argument("<id>", "item ID to restore")
    .option("--layout <layout>", "config ID or name (optional when there is only one)")
    .action(async (itemId: string, opts: { layout?: string }) => {
      await ctx.withApp(async (app) => {
        const ref = resolveLayoutArg(app, opts.layout);
        const view = restoreReviewItem(app, ref, itemId);
        const name = listLayouts(app).find((l) => l.id === view.layoutId)?.name ?? ref;
        print(ctx.io, ctx.format(), {
          json: viewJson(view),
          ids: [itemId],
          table: `Restored review item ${itemId} on ${name}.`,
        });
      });
    });
}
