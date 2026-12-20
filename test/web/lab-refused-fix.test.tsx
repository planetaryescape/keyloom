// R10-12: a fix whose proposal keyloom's checks refused says why beside it, and offers Type again in Apply's place, never an Apply that is
// off with no reason. A fix keyloom never proposed (#313 review) never says a check refused it.
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { LabReadout, LabSession } from "../../src/api/lab.ts";
import { LabPanel } from "../../src/web/lab/LabScreens.tsx";
import { NOT_PROPOSED, READ_WITH_FIXES, noProposalWords } from "../../src/web/lab/lab-words.ts";
import { type Lab, labPreview } from "../../src/web/lab/useLab.ts";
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
  renderToStaticMarkup(<LabPanel lab={lab(s, trying)} heat="speed" onHeat={() => {}} onApply={async () => {}} onClose={() => {}} />);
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
  await mount(<LabPanel lab={session} heat="speed" onHeat={() => {}} onApply={async () => {}} onClose={() => {}} />);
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

test("a timing fix follows the finding, while a finger drill leads with all ten fingers", async () => {
  const model = lab(suggestion("Keep these keys"), null);
  if (model.phase.kind !== "readout") throw new Error("Expected a readout");
  const results = model.phase.readout;
  results.fingersLead = "Your left index made four errors.";
  results.findings = [
    { id: "fg", kind: "misfire", sentence: "F sent Shift.", positions: [16, 17] },
    { id: "f", kind: "mod-tap-hold", sentence: "You held F for 296 ms.", positions: [16] },
  ];
  const stage = () => <LabPanel lab={model} heat="speed" onHeat={() => {}} onApply={async () => {}} onClose={() => {}} />;
  const { render } = await mount(stage());
  const order = () => Array.from(document.querySelectorAll(".lab-headline, .lab-fingers, .lab-finding, .lab-fix"), (element) => element.className);
  expect(order()).toEqual(["lab-headline", "lab-finding", "lab-fix", "lab-finding", "lab-fingers"]);
  expect(document.querySelectorAll(".lab-finger-rows li")).toHaveLength(10);
  expect(document.querySelector(".lab-finding")?.getAttribute("aria-pressed")).toBe("false");
  results.passageId = "finger-drill";
  await render(stage());
  expect(order()).toEqual(["lab-headline", "lab-fingers", "lab-finding", "lab-fix", "lab-finding"]);
  expect(document.querySelectorAll(".lab-finger-rows li")).toHaveLength(10);
});

test("opening a finding shows its replay and lists each fix once, keeping the other fixes available", async () => {
  const example = { position: 16, held: "F", next: "G", heldMs: 296, overlapMs: 92, termMs: 280 };
  const model = lab({ ...suggestion(null), example, before: 1, removed: 1 }, null);
  if (model.phase.kind !== "readout") throw new Error("Expected a readout");
  const phase = model.phase;
  phase.readout.suggestions.unshift({ ...suggestion(null), title: "Change the right hand", example: { ...example, position: 21 } });
  phase.readout.findings = [{ id: "fg", kind: "misfire", sentence: "F sent Shift.", positions: [16, 17] }];
  model.openFinding = (id) => { phase.open = id; };
  const stage = () => <LabPanel lab={model} heat="speed" onHeat={() => {}} onApply={async () => {}} onClose={() => {}} />;
  const { render } = await mount(stage());
  const toggle = async () => {
    await act(async () => button("F sent Shift.")?.click());
    await render(stage());
  };
  await toggle();
  expect(document.querySelector(".lab-finding")?.getAttribute("aria-expanded")).toBe("true");
  expect(document.querySelector(".lab-finding-more")?.textContent).toContain("You held F for 296 ms.");
  expect(document.querySelector(".lab-finding-more .lab-fix")?.textContent).toContain("1 misfire removed, none added");
  expect(document.querySelector(".lab-suggestions .lab-fix")?.textContent).toContain("Change the right hand");
  expect(document.querySelectorAll(".lab-fix")).toHaveLength(2);
  expect(button(READ_WITH_FIXES)).toBeDefined();
  await toggle();
  expect(document.querySelector(".lab-finding-more")).toBeNull();
  expect(document.querySelectorAll(".lab-suggestions .lab-fix")).toHaveLength(2);
});

test("a recording can be previewed without applying it and going back restores the right button", async () => {
  const base = suggestion(null);
  const proposal: NonNullable<typeof base.proposal> = {
    changeSetId: "duration", proposalGroup: null, title: base.title, explanation: "Replay this example", status: "proposed", ops: [],
    validation: { ok: true, errors: [], warnings: [], diff: { changed: [], displaced: [], dropped: [], relearnCount: 0, retuned: [], reminders: [] } },
    decisionDraft: null, tradeoffs: { gains: [], costs: [] },
  };
  const s = { ...base, proposal, affected: [{ layer: "Base", keys: ["F hold Shift", "S hold Option"] }, { layer: "Nav", keys: ["K hold Control"] }] };
  const choices: Array<number | null> = [];
  let applied = false;
  const renderStage = (trying: number | null) => {
    const current = lab(s, trying);
    if (current.phase.kind !== "readout") throw new Error("Expected a readout");
    current.phase.readout.suggestions.unshift({ ...s, title: "Another option" });
    current.tryFix = (index) => choices.push(index);
    return <LabPanel lab={current} heat="speed" onHeat={() => {}} onApply={async () => { applied = true; }} onClose={() => {}} />;
  };
  const { render } = await mount(renderStage(null));
  const second = () => document.querySelectorAll<HTMLButtonElement>(".lab-fix .bar-apply").item(1);
  expect(document.getElementById(second().getAttribute("aria-describedby") ?? "")?.textContent).toBe(s.title);
  await act(async () => second()?.click());
  await render(renderStage(1));
  expect(document.activeElement?.textContent).toBe(s.title);
  expect(document.querySelector(".lab-legend")?.textContent).toContain("Not applied");
  expect(document.querySelector(".lab-scope summary")?.textContent).toBe("3 bindings on 2 layers");
  expect([...document.querySelectorAll(".lab-scope h3")].map((item) => item.textContent)).toEqual(["Base · 2", "Nav · 1"]);
  expect(document.querySelector(".lab-scope")?.textContent).toContain("K hold Control");
  await act(async () => button("Not this")?.click());
  await render(renderStage(null));
  expect(document.activeElement).toBe(second());
  expect(choices).toEqual([1, null]);
  expect(applied).toBe(false);
});

test("only a proposed fix the user is currently trying can replace the board", () => {
  const base = suggestion(null);
  const proposal: NonNullable<typeof base.proposal> = {
    changeSetId: "chordal", proposalGroup: null, title: "Keep quick rolls as letters", explanation: "Same-hand rolls stay taps.", status: "proposed",
    ops: [{ op: "setFirmwareSetting", setting: { firmware: "qmk", key: "CHORDAL_HOLD", value: true } }],
    validation: { ok: true, errors: [], warnings: [], diff: { changed: [], displaced: [], dropped: [], relearnCount: 0, retuned: [], reminders: [] } },
    decisionDraft: null, tradeoffs: { gains: [], costs: [] },
  };
  const s = { ...base, proposal, affected: [{ layer: "Base", keys: ["S hold Option"] }] };
  expect(labPreview(lab(s, null).phase)).toBeNull();
  expect(labPreview(lab(s, 0).phase)).toBe(proposal);
  expect(labPreview(lab(s, 1).phase)).toBeNull();
  expect(labPreview(lab(base, 0).phase)).toBeNull();
  expect(render(s, 0)).toContain("1 binding on 1 layer");
  expect(render(s, 0)).toContain("wait for the hold");
  for (const status of ["applied", "rejected", "superseded"] as const) {
    const closed = { ...s, proposal: { ...proposal, status } };
    expect(labPreview(lab(closed, 0).phase)).toBeNull();
    expect(render(closed, 0)).not.toContain("Not applied");
    expect(render(closed, 0)).not.toMatch(/>Apply</);
  }
});

test("a replay names all four counts even when a change removes some misfires and adds another", async () => {
  const s = { ...suggestion(null), before: 6, after: 3, removed: 4, introduced: 1 };
  expect(render(s, null)).toContain("4 of 6 misfires removed, 1 added");
  await mount(<LabPanel lab={lab(s, 0)} heat="speed" onHeat={() => {}} onApply={async () => {}} onClose={() => {}} />);
  const table = document.querySelector("table.lab-count");
  expect(table?.querySelector("caption")?.textContent).toBe("Misfires on these keys");
  expect([...document.querySelectorAll("table thead th[scope=col]")].map((cell) => cell.textContent)).toEqual(["Before", "After", "Removed", "New"]);
  expect([...document.querySelectorAll("table tbody tr td")].map((cell) => cell.textContent)).toEqual(["6", "3", "4", "1"]);
});
