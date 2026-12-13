import { expect, spyOn, test } from "bun:test";
import { validate } from "../../src/validation/validate.ts";
import { useOpsCheck } from "../../src/web/editor/useCheck.ts";
import { act, mount, setUpDom } from "../helpers/dom.tsx";
import { key, tiny, tinyBoard } from "../helpers/tiny.ts";

await setUpDom();

const ops = (code: string) => [{ op: "setBinding" as const, at: { layerId: "base", position: 0 }, binding: key(code) }];

function Draft({ code, revision = "one", onCheck }: {
  code: string;
  revision?: string;
  onCheck: (ok: boolean) => void;
}) {
  const check = useOpsCheck({ token: "test", layoutRef: "daily", revisionId: revision, ops: ops(code) });
  const save = async () => onCheck((await check.checkNow())?.ok === true);
  return <button type="button" onClick={save}>{check.state.status}</button>;
}

function delayedCheck() {
  const answer = Promise.withResolvers<Response>();
  const signals: (AbortSignal | null | undefined)[] = [];
  const request = (_url: RequestInfo | URL, init?: RequestInit) => {
    signals.push(init?.signal);
    return answer.promise;
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(request, { preconnect: globalThis.fetch.preconnect }));
  const complete = () => act(async () => answer.resolve(Response.json({ validation: validate(tinyBoard, tiny(), ops("W")) })));
  return { fetch, signals, complete };
}

test("an immediate save and a second request share the running check", async () => {
  const check = delayedCheck();
  try {
    const answers: boolean[] = [];
    const draft = <Draft code="W" onCheck={(ok) => answers.push(ok)} />;
    const root = await mount(draft);
    await act(async () => {
      document.querySelector("button")?.click();
      document.querySelector("button")?.click();
    });
    expect(check.signals.length).toBe(1);
    expect(answers).toEqual([]);
    await root.render(draft);
    await check.complete();
    expect(answers).toEqual([true, true]);
    expect(document.querySelector("button")?.textContent).toBe("done");
  } finally {
    check.fetch.mockRestore();
  }
});

for (const change of ["key", "revision", "close"] as const) {
  const action = change === "close" ? "closing the editor" : `changing the ${change}`;
  test(`${action} cancels the old save even when its check passes late`, async () => {
    const check = delayedCheck();
    try {
      const answers: boolean[] = [];
      const onCheck = (ok: boolean) => answers.push(ok);
      const root = await mount(<Draft code="W" onCheck={onCheck} />);
      await act(async () => document.querySelector("button")?.click());
      await root.render(change === "close" ? null : <Draft code={change === "key" ? "M" : "W"} revision={change === "revision" ? "two" : "one"} onCheck={onCheck} />);
      expect(check.signals[0]?.aborted).toBe(true);
      await check.complete();
      expect(answers).toEqual([false]);
      expect(document.querySelector("button")?.textContent).toBe(change === "close" ? undefined : "checking");
    } finally {
      check.fetch.mockRestore();
    }
  });
}
