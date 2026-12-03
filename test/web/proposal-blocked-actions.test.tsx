// D-688: a proposal that can't apply puts "Plan a revised proposal" in Apply's place and style; one that can't be revised either says so
// and offers only Not this.
import { expect, test } from "bun:test";
import { applyOps, getLayout, importLayout, openApp, proposeChange } from "../../src/app/index.ts";
import { toCard } from "../../src/app/proposal-card.ts";
import { findChangeSet } from "../../src/persistence/change-sets.ts";
import { evaluate } from "../../src/validation/validate.ts";
import { ApiError } from "../../src/web/api.ts";
import { UNREADABLE_WORDS } from "../../src/web/shell/unexpected.ts";
import { ProposalCard } from "../../src/web/chat/ProposalCard.tsx";
import { AssistantMessage } from "../../src/web/chat/Turns.tsx";
import { FIXTURE_DIR } from "../helpers/board.ts";
import { act, button, mount, press, setUpDom } from "../helpers/dom.tsx";
import { setKey } from "../helpers/ops.ts";
import { tempDir } from "../helpers/tmp.ts";

await setUpDom();

async function openProposal() {
  const app = openApp({ dataDir: tempDir() });
  const { layoutId } = await importLayout(app, { board: "zsa/moonlander", source: FIXTURE_DIR });
  const proposal = proposeChange(app, layoutId, { source: "agent", title: "F17 on the index", explanation: "Put F17 under the index finger.", ops: setKey(33, "F17") });
  const { document: layout, board } = getLayout(app, layoutId);
  const card = toCard(findChangeSet(app.db, proposal.id)!);
  return { app, layoutId, layout, board: board.definition, card };
}

const pressApply = async () => {
  const apply = [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Apply"));
  if (apply === undefined) throw new Error("no Apply button");
  await act(async () => {
    apply.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};
const applyButton = () => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Apply"));
const actions = () => [...document.querySelectorAll(".proposal-bar-foot button")].map((b) => `${b.className}: ${b.textContent}`);

for (const compact of [true, false]) {
  test(`${compact ? "the bar's" : "the full"} card: a layout that moved on plans a revision where Apply was`, async () => {
    const { app, layout, board, card } = await openProposal();
    try {
      const asked: string[] = [];
      await mount(
        <ProposalCard proposal={card} layout={layout} board={board} pinned onPreview={() => {}} onPin={() => {}} onOpenRelease={() => {}} compact={compact}
          onApply={async () => { throw new ApiError(409, "stale", { code: "stale_base" }); }}
          onAskAgain={(_, reasons) => asked.push(...reasons)} />,
      );
      await pressApply();
      expect(applyButton()).toBeUndefined();
      const plan = button("Plan a revised proposal");
      expect(plan?.className).toBe(compact ? "bar-apply" : "button button-primary");
      expect([...document.querySelectorAll("button")].filter((b) => b.textContent === "Plan a revised proposal")).toHaveLength(1);
      expect(document.body.textContent).toContain("no longer applies cleanly");
      await press("Plan a revised proposal");
      expect(asked.length).toBeGreaterThan(0);
    } finally {
      app.db.close();
    }
  });
}

for (const variant of [{ compact: true, line: true }, { compact: true }, { compact: false }]) {
  test(`${variant.compact ? (variant.line ? "the folded line" : "the bar's card") : "the full card"}: a server refusal for validation keeps Apply and offers the revision beside it`, async () => {
    const { app, layout, board, card } = await openProposal();
    try {
      const refusal = evaluate(board, layout, setKey(33, "F17", "missing")).result;
      expect(refusal.ok).toBe(false);
      const asked: string[] = [];
      await mount(
        <ProposalCard proposal={card} layout={layout} board={board} pinned onPreview={() => {}} onPin={() => {}} onOpenRelease={() => {}} {...variant}
          onApply={async () => { throw new ApiError(409, "1 validation error", { code: "validation_failed", validation: refusal }); }}
          onAskAgain={(_, reasons) => asked.push(...reasons)} />,
      );
      await pressApply();
      expect(applyButton()?.disabled).toBe(false);
      const plan = button("Plan a revised proposal");
      expect(plan?.className).toBe("bar-link");
      expect([...document.querySelectorAll("button")].filter((b) => b.textContent === "Plan a revised proposal")).toHaveLength(1);
      await press("Plan a revised proposal");
      expect(asked.length).toBeGreaterThan(0);
    } finally {
      app.db.close();
    }
  });
}

test("an open native-binding confirmation gives way to the revision when the layout invalidates the proposal", async () => {
  const { app, layoutId, board } = await openProposal();
  try {
    const before = getLayout(app, layoutId);
    const ops = before.document.layers.flatMap((layer) => layer.bindings.flatMap((binding, position) => binding.kind === "native" && binding.source === "OSM(MOD_LSFT)" ? setKey(position, "F17", layer.id) : []));
    expect(ops.length).toBeGreaterThan(0);
    const proposal = proposeChange(app, layoutId, { source: "agent", title: "Replace the custom key", explanation: "Replace it deliberately.", ops });
    applyOps(app, layoutId, { baseRevisionId: before.revision.id, ops: setKey(57, "F20"), summary: "Advance the target" });
    const after = getLayout(app, layoutId).document;
    const card = toCard(findChangeSet(app.db, proposal.id)!);
    expect(evaluate(board, after, card.ops).result.ok).toBe(false);
    for (const compact of [true, false]) {
      const node = (layout: typeof after) => (
        <ProposalCard proposal={card} layout={layout} board={board} pinned onPreview={() => {}} onPin={() => {}} onOpenRelease={() => {}} onAskAgain={() => {}} onApply={async () => {}} compact={compact} />
      );
      const { render } = await mount(node(before.document));
      await pressApply();
      expect(document.body.textContent).toContain("Replace and apply");
      await render(node(after));
      expect(document.body.textContent).not.toContain("Replace and apply");
      expect(document.querySelector('[role="alertdialog"]')).toBeNull();
      expect(button("Plan a revised proposal")?.className).toBe(compact ? "bar-apply" : "button button-primary");
      expect(button("Keep it")).toBeUndefined();
      document.body.innerHTML = "";
    }
  } finally {
    app.db.close();
  }
});

test("a proposal set aside elsewhere can't be revised: the card says so and offers only Not this", async () => {
  const { app, layout, board, card } = await openProposal();
  try {
    await mount(
      <ProposalCard proposal={card} layout={layout} board={board} pinned onPreview={() => {}} onPin={() => {}} onOpenRelease={() => {}} onAskAgain={() => {}} compact
        onApply={async () => { throw new ApiError(400, "change set is applied, not proposed", { code: "not_open" }); }} />,
    );
    await pressApply();
    expect(actions()).toEqual(["bar-link: Not this"]);
    expect(button("Plan a revised proposal")).toBeUndefined();
    expect(document.querySelector(".proposal-unrevisable")?.textContent).toBe("keyloom can't apply this proposal or plan a revision of it.");
  } finally {
    app.db.close();
  }
});

test("an answer that fails the same way every time keeps no Apply that can't pass, and says no revision is offered", async () => {
  const { app, layout, board, card } = await openProposal();
  try {
    await mount(
      <ProposalCard proposal={card} layout={layout} board={board} pinned onPreview={() => {}} onPin={() => {}} onOpenRelease={() => {}} onAskAgain={() => {}} compact
        onApply={async () => { throw new ApiError(400, UNREADABLE_WORDS, { code: "unreadable" }); }} />,
    );
    await pressApply();
    expect(actions()).toEqual(["bar-link: Not this"]);
    expect(document.querySelector(".proposal-unrevisable")).not.toBeNull();
  } finally {
    app.db.close();
  }
});

test("a proposal the validator refuses after the layout changed plans a revision as the primary action", async () => {
  const { app, layoutId, board } = await openProposal();
  try {
    const head = getLayout(app, layoutId);
    applyOps(app, layoutId, { baseRevisionId: head.revision.id, ops: [{ op: "addLayer", layer: { id: "gone", name: "Gone" }, afterLayerId: head.document.layers.at(-1)!.id }], summary: "Add a layer" });
    const proposal = proposeChange(app, layoutId, { source: "agent", title: "F17 on Gone", explanation: "Use Gone.", ops: setKey(33, "F17", "gone") });
    applyOps(app, layoutId, { baseRevisionId: getLayout(app, layoutId).revision.id, ops: [{ op: "removeLayer", layerId: "gone" }], summary: "Remove it" });
    await mount(
      <ProposalCard proposal={toCard(findChangeSet(app.db, proposal.id)!)} layout={getLayout(app, layoutId).document} board={board} pinned onPreview={() => {}} onPin={() => {}} onOpenRelease={() => {}} onAskAgain={() => {}} onApply={async () => {}} compact />,
    );
    expect(actions()).toEqual(["bar-link: Not this", "bar-apply: Plan a revised proposal"]);
    expect(document.querySelector(".proposal-notes")?.compareDocumentPosition(document.querySelector(".proposal-bar-foot") as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  } finally {
    app.db.close();
  }
});

test("a refusal with no proposal recorded offers Plan a revised proposal as the primary button", async () => {
  const { app, layout, board } = await openProposal();
  try {
    const turn: Parameters<typeof AssistantMessage>[0]["turn"] = { kind: "assistant", id: "t1", text: "", activity: null, proposals: [], priorities: [], question: null, phase: "done", failure: null, ending: null };
    await mount(
      <AssistantMessage turn={turn} layout={layout} board={board} pinnedId={null} onPreview={() => {}} onPin={() => {}} onApply={async () => {}} onRemovePriority={async () => {}} onAskAgain={() => {}} onOpenRelease={() => {}} onRetry={() => {}} onAnswer={() => {}} compact
        refusalRecovery={{ reasons: ["The change refers to something missing from the layout."], onPlan: () => {} }} />,
    );
    expect(button("Plan a revised proposal")?.className).toBe("bar-apply proposal-plan");
  } finally {
    app.db.close();
  }
});
