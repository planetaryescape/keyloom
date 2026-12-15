import { afterEach, expect, spyOn, test } from "bun:test";
import type { ApplyRequest, CheckRequest } from "../../src/api/http.ts";
import type { ChangeOp } from "../../src/layout/change.ts";
import type { Combo } from "../../src/layout/schema.ts";
import { validate } from "../../src/validation/validate.ts";
import { ComboEditor, draftFromCombo } from "../../src/web/combos/ComboPane.tsx";
import { act, button, mount, setUpDom } from "../helpers/dom.tsx";
import { key, tiny, tinyBoard } from "../helpers/tiny.ts";

await setUpDom();

const undo: Combo = { id: "undo", name: "Undo", positions: [0, 3], layerIds: "all", output: { kind: "key", code: "Z", mods: ["LGUI"] } };
const layout = tiny({ combos: [...tiny().combos, undo] });
const remove = () => document.querySelector<HTMLButtonElement>('button[aria-label="Delete this combo"]')!.click();
const modal = () => document.querySelector<HTMLDialogElement>("dialog[open]");
const noop = () => {};
let restore: () => void = noop;
afterEach(() => restore());

function editor({ original = undo, pause = false, stale = false } = {}) {
  const checks: CheckRequest[] = [];
  const writes: ApplyRequest[] = [];
  const completed: string[] = [];
  const replied = Promise.withResolvers<void>();
  const ready = Promise.withResolvers<void>();
  const real = globalThis.fetch;
  const answer = async (path: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method !== "POST") return real(path, init);
    const body: ApplyRequest = JSON.parse(String(init.body));
    const validation = validate(tinyBoard, layout, body.ops);
    if (String(path).endsWith("/check")) {
      checks.push(body);
      replied.resolve();
      if (pause) await ready.promise;
      return Response.json({ validation });
    }
    writes.push(body);
    if (stale) return Response.json({ error: { code: "stale_base", message: "This layout changed." } }, { status: 409 });
    return Response.json({ validation, decisionId: null, revisionId: "two", changeSetId: "edit" });
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(answer, { preconnect: real.preconnect }));
  restore = () => fetch.mockRestore();
  const render = (combo: Combo) => <ComboEditor token="test" layoutRef="daily" revisionId="one" layout={layout}
    layerId="base" draft={{ ...draftFromCombo(combo), source: layout.combos.find((c) => c.id === combo.id)! }} onDraft={noop} picking={false} onPicking={noop} onBack={noop}
    onApplied={async () => { completed.push("applied"); }} onStale={() => completed.push("stale")} />;
  return { checks, writes, completed, replied: replied.promise, resume: () => ready.resolve(), render, start: () => mount(render(original)) };
}

const replacement = { ...undo, output: key("Z") };
const drop: ChangeOp = { op: "dropFunction", function: "key:Z+LGUI", reason: expect.stringContaining("A + D") };

test("replacing the last shortcut names the loss and asks before adding the exact drop", async () => {
  const edit = editor({ original: replacement });
  await edit.start();
  await act(() => edit.replied);
  expect(edit.checks[0]?.ops).toEqual([{ op: "upsertCombo", combo: replacement }]);
  expect(document.querySelector(".card-foot-note")?.textContent).toContain("⌘Z");
  await act(() => button("Review change")!.click());
  expect(modal()?.textContent).toContain("Before");
  expect(modal()?.textContent).toContain("After");
  await act(() => button("Cancel")!.click());
  expect(edit.writes).toBeEmpty();
  expect(modal()).toBeNull();
  await act(() => button("Review change")!.click());
  await act(() => {
    button("Replace anyway")!.click();
    button("Replace anyway")!.click();
  });
  expect(edit.writes).toHaveLength(1);
  expect(edit.writes[0]?.ops).toEqual([{ op: "upsertCombo", combo: replacement }, drop]);
  expect(edit.completed).toEqual(["applied"]);
});

test("deletion checks the saved combo, waits for the answer, and warns about the draft", async () => {
  const edit = editor({ original: { ...replacement, positions: [1, 3] }, pause: true });
  await edit.start();
  await act(remove);
  expect(button("Delete combo")?.disabled).toBe(true);
  expect(modal()?.textContent).toContain("A + D");
  expect(modal()?.textContent).toContain("discards your edits");
  expect(edit.checks.at(-1)?.ops).toEqual([{ op: "removeCombo", comboId: "undo" }]);
  expect(edit.writes).toBeEmpty();
  await act(edit.resume);
  expect(modal()?.textContent).toContain("last copy of ⌘Z");
  await act(() => button("Delete combo")!.click());
  expect(edit.writes[0]?.ops).toEqual([{ op: "removeCombo", comboId: "undo" }, drop]);
  expect(edit.completed).toEqual(["applied"]);
});

test("losing the only way into Nav cannot be approved as a plain shortcut loss", async () => {
  const edit = editor({ original: layout.combos[0]! });
  await edit.start();
  expect(document.querySelector(".card-apply")).toBeNull();
  await act(remove);
  expect(modal()?.querySelector(".issue-error")?.textContent).toContain("Nav");
  expect(button("Delete combo")?.disabled).toBe(true);
  await act(() => button("Delete combo")!.click());
  expect(edit.writes).toBeEmpty();
});

test("cancelling a deletion ignores its late answer and cannot approve a new draft", async () => {
  const edit = editor({ pause: true });
  const root = await edit.start();
  await act(remove);
  await act(() => modal()!.dispatchEvent(new window.Event("cancel", { cancelable: true })));
  expect(modal()).toBeNull();
  await root.render(edit.render(replacement));
  await act(edit.resume);
  expect(document.querySelector<HTMLButtonElement>(".card-apply")?.disabled).toBe(true);
  expect(edit.writes).toBeEmpty();
});

test("a newer layout never reports the deletion as saved", async () => {
  const edit = editor({ stale: true });
  await edit.start();
  await act(remove);
  await act(() => button("Delete combo")!.click());
  expect(edit.completed).toEqual(["stale"]);
});
