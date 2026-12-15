// R10-12: a fix whose proposal keyloom's checks refused says why beside it, and offers Type again in Apply's place, never an Apply that is
// off with no reason. A fix keyloom never proposed (#313 review) never says a check refused it.
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { LabReadout, LabSession } from "../../src/api/lab.ts";
import { LabPanel } from "../../src/web/lab/LabScreens.tsx";
import { NOT_PROPOSED, READ_WITH_FIXES, noProposalWords } from "../../src/web/lab/lab-words.ts";
import type { Lab } from "../../src/web/lab/useLab.ts";
import { act, button, mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

const suggestion = (problem: string | null | undefined): LabReadout["suggestions"][number] => ({
  title: "Raise the tapping term", before: 4, after: 0, removed: 4, introduced: 0, example: null, proposal: null, ...(problem === undefined ? {} : { problem }),
});
const readout = (s: LabReadout["suggestions"][number]): LabReadout => ({
  presses: 100, durationMs: 1000, passageId: "prose", counts: { typo: 0, misfireHold: 4, missed: 0 } as LabReadout["counts"],
  fingersLead: "", fingers: [], findings: [], suggestions: [s], notes: [],
});
const lab = (s: LabReadout["suggestions"][number], trying: number | null, showSession: Lab["showSession"] = async () => {}): Lab => ({
  token: "t", phase: { kind: "readout", session: { id: "s1" } as LabSession, readout: readout(s), open: null, trying }, passages: [], canRecord: { ok: true, why: null }, sessions: [],
  problem: null, problemCode: null, loadFailed: false, startPending: false, discardPending: false, deleting: null, reload: () => {}, start: async () => {}, retry: async () => {}, stop: async () => {},
  cancel: async () => {}, showSession, remove: async () => {}, openFinding: () => {}, tryFix: () => {}, again: () => {}, readAgain: null,
}) as Lab;
const render = (s: LabReadout["suggestions"][number], trying: number | null) =>
  renderToStaticMarkup(<LabPanel lab={lab(s, trying)} heat="speed" onHeat={() => {}} onTry={() => {}} onApply={async () => {}} onClose={() => {}} />);
const html = (text: string) => text.replace(/'/g, "&#x27;").replace(/"/g, "&quot;");

test("the words name the check's reason, with a full stop", () => {
  expect(noProposalWords("You asked to keep this where it is")).toBe("keyloom's checks refused this fix on your layout as it is now, so it can't be applied. You asked to keep this where it is.");
  expect(noProposalWords("this breaks a rule.")).toEndWith(" This breaks a rule.");
  expect(noProposalWords("")).toBe("keyloom's checks refused this fix on your layout as it is now, so it can't be applied.");
});

test("the read-out's list says why beside a refused fix", () => {
  const out = render(suggestion("You asked to keep this where it is"), null);
  expect(out).toContain(html(noProposalWords("You asked to keep this where it is")));
  expect(out).not.toContain("Try the fix");
});

test("a refused fix being tried hides Apply and offers Type again, with the reason", () => {
  const out = render(suggestion("You asked to keep this where it is"), 0);
  expect(out).toContain(html(noProposalWords("You asked to keep this where it is")));
  expect(out).toContain("Type again");
  expect(out).not.toMatch(/>Apply</);
});

test("a fix keyloom never proposed says so, never that a check refused it", () => {
  // `lab analyse --no-propose` stores no problem, and the readout sends null; an older keyloom sends none at all.
  for (const problem of [null, undefined]) {
    expect(noProposalWords(problem)).toBe(NOT_PROPOSED);
    const out = render(suggestion(problem), null);
    expect(out).toContain(html(NOT_PROPOSED));
    expect(out).not.toContain("refused");
    expect(out).not.toContain("Try the fix");
  }
});

test("a read-out with a fix never proposed offers Read it again with fixes, which reads the session again with proposals", async () => {
  const calls: Array<[string, boolean]> = [];
  const session = lab(suggestion(null), null, async (id, run) => { calls.push([id, run]); });
  await mount(<LabPanel lab={session} heat="speed" onHeat={() => {}} onTry={() => {}} onApply={async () => {}} onClose={() => {}} />);
  await act(async () => button(READ_WITH_FIXES)?.click());
  expect(calls).toEqual([["s1", true]]);
  // A refused fix was proposed and checked already, so reading again would refuse it the same way: no such button.
  expect(render(suggestion("You asked to keep this where it is"), null)).not.toContain(READ_WITH_FIXES);
});

test("a fix keyloom never proposed, being tried, offers Type again in Apply's place", () => {
  const out = render(suggestion(null), 0);
  expect(out).toContain(html(NOT_PROPOSED));
  expect(out).toContain("Type again");
  expect(out).not.toMatch(/>Apply</);
});

test("a recording can be previewed without applying it and going back restores the right button", async () => {
  const base = suggestion(null);
  const proposal: NonNullable<typeof base.proposal> = {
    changeSetId: "duration", proposalGroup: null, title: base.title, explanation: "Replay this example", status: "proposed", ops: [],
    validation: { ok: true, errors: [], warnings: [], diff: { changed: [], displaced: [], dropped: [], relearnCount: 0, retuned: [], reminders: [] } },
    decisionDraft: null, tradeoffs: { gains: [], costs: [] },
  };
  const s = { ...base, proposal };
  const choices: Array<number | null> = [];
  let applied = false;
  const renderStage = (trying: number | null) => {
    const current = lab(s, trying);
    if (current.phase.kind !== "readout") throw new Error("Expected a readout");
    current.phase.readout.suggestions.unshift({ ...s, title: "Another option" });
    current.tryFix = (index) => choices.push(index);
    return <LabPanel lab={current} heat="speed" onHeat={() => {}} onTry={() => {}} onApply={async () => { applied = true; }} onClose={() => {}} />;
  };
  const { render } = await mount(renderStage(null));
  const second = () => document.querySelectorAll<HTMLButtonElement>(".lab-fix .bar-apply").item(1);
  await act(async () => second()?.click());
  await render(renderStage(1));
  expect(document.activeElement?.textContent).toBe(s.title);
  await act(async () => button("Not this")?.click());
  await render(renderStage(null));
  expect(document.activeElement).toBe(second());
  expect(choices).toEqual([1, null]);
  expect(applied).toBe(false);
});

test("a replay names all four counts even when a change removes some misfires and adds another", async () => {
  const s = { ...suggestion(null), before: 6, after: 3, removed: 4, introduced: 1 };
  await mount(<LabPanel lab={lab(s, 0)} heat="speed" onHeat={() => {}} onTry={() => {}} onApply={async () => {}} onClose={() => {}} />);
  const table = document.querySelector("table.lab-count");
  expect(table?.querySelector("caption")?.textContent).toBe("Misfires on these keys");
  expect([...document.querySelectorAll("table thead th[scope=col]")].map((cell) => cell.textContent)).toEqual(["Before", "After", "Removed", "New"]);
  expect([...document.querySelectorAll("table tbody tr td")].map((cell) => cell.textContent)).toEqual(["6", "3", "4", "1"]);
});
