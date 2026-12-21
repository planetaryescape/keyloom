import { expect, spyOn, test } from "bun:test";
import type { LabPassage } from "../../src/api/lab.ts";
import { LabPanel, LabStage } from "../../src/web/lab/LabScreens.tsx";
import { useLab } from "../../src/web/lab/useLab.ts";
import { act, button, mount, press, setUpDom, type } from "../helpers/dom.tsx";

await setUpDom();

const starter = { id: "starter", title: "Starter", why: "Try the main keys", text: "A synthetic practice passage." };
const fixes = { onSync: () => {}, onOpenRelease: () => {}, onOpenInputMonitoring: () => {} };

function Harness({ open, onClose = () => {}, phone = false, onReview = () => {} }: { open: boolean; onClose?: () => void; phone?: boolean; onReview?: () => void }) {
  const lab = useLab("token", "daily", open);
  return open ? (
    <>
      <LabStage lab={lab} boardName="Moonlander" phone={phone} onClose={onClose} onType={() => {}} fixes={fixes} review={{ open: onReview, detail: "Layer Magic has no direct return key" }} />
      <LabPanel lab={lab} heat="speed" onHeat={() => {}} onApply={async () => {}} onClose={onClose} />
    </>
  ) : null;
}

function fakeLab({ delayedPassages = false, failCancel = false, loseStop = false, earlier = 0, delayReload = false, refusal = "" } = {}) {
  const passages = Promise.withResolvers<Response>();
  const start = Promise.withResolvers<Response>();
  const cancel = Promise.withResolvers<Response>();
  const deletion = Promise.withResolvers<Response>();
  const reload = Promise.withResolvers<Response>();
  let lists = 0;
  const sessions = Array.from({ length: earlier }, (_, i) => ({
    id: `saved${i}`, layoutId: "daily", passageId: "starter", startedAt: 500000 - i * 60000, endedAt: 530000 - i * 60000,
    eventCount: 20 + i, analysed: false, warnings: [],
  }));
  const writes: string[] = [];
  const requests: unknown[] = [];
  const typed: string[] = [];
  const list = () => Response.json({ passages: [starter], canRecord: true, why: null });
  const route = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const path = String(input);
    if (init?.method === "POST") writes.push(path);
    if (path === "/api/lab/daily/passages") return delayedPassages ? passages.promise : list();
    if (path === "/api/lab/daily/sessions") return delayReload && lists++ > 0 ? reload.promise : Response.json({ sessions });
    if (path.startsWith("/api/lab/sessions/") && path.endsWith("/delete")) return deletion.promise;
    if (path === "/api/lab/daily/recording") {
      requests.push(JSON.parse(String(init?.body)));
      if (refusal && requests.length === 1) return Response.json({ error: { code: refusal, message: "Cannot record." } }, { status: 409 });
      return start.promise;
    }
    if (path === "/api/lab/recording/stop") {
      typed.push(JSON.parse(String(init?.body)).typedText);
      if (loseStop) throw new TypeError("Network error");
      return Response.json({ error: { code: "not_recording", message: "No recording is running." } }, { status: 409 });
    }
    if (path === "/api/lab/recording/cancel") return failCancel && writes.filter((value) => value === path).length === 1 ? cancel.promise : Response.json({});
    throw new Error(`Unexpected lab request ${path}`);
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(route, { preconnect: globalThis.fetch.preconnect }));
  return {
    writes, requests, typed, fetch,
    deleteReply: (response: Response = Response.json({})) => act(async () => deletion.resolve(response)),
    finishReload: () => act(async () => reload.resolve(Response.json({ sessions: [...sessions, { ...sessions[0], id: "fresh", analysed: true }] }))),
    loadPassages: () => act(async () => passages.resolve(list())),
    acceptStart: (passage: LabPassage = starter) => act(async () => start.resolve(Response.json({ recording: { passage, startedAt: Date.now() } }))),
    failCancel: () => act(async () => cancel.resolve(Response.json({ error: { code: "unreachable", message: "The server did not answer." } }, { status: 503 }))),
  };
}

test("a disconnected keyboard can review the saved layout without another recording request", async () => {
  const fake = fakeLab({ refusal: "not_connected", earlier: 1 });
  let reviews = 0;
  try {
    await mount(<Harness open onReview={() => reviews++} />);
    await press("Start listening");
    expect(document.querySelector(".lab-past")).toBeTruthy();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("USB");
    const review = document.querySelector<HTMLButtonElement>(".lab-review");
    expect(review?.textContent).toContain("Layer Magic has no direct return key");
    await act(() => review?.click());
    expect(reviews).toBe(1);
    expect(fake.requests).toEqual([{ passageId: "starter" }]);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("after a refusal only Start listening can record, using the current passage", async () => {
  const fake = fakeLab({ refusal: "not_connected" });
  try {
    const { render } = await mount(<Harness open />);
    await press("Start listening");
    await act(() => document.querySelector<HTMLInputElement>('input[value="own"]')?.click());
    expect(button("Start listening")?.disabled).toBe(true);
    await type(".lab-own", "fresh passage");
    await render(<Harness open phone />);
    expect(button("Start listening")).toBeUndefined();
    expect(button("Try again")?.textContent).toBeUndefined();
    expect(document.querySelector(".lab-review")).toBeTruthy();
    await render(<Harness open />);
    expect(document.querySelector<HTMLTextAreaElement>(".lab-own")?.value).toBe("fresh passage");
    await press("Start listening");
    expect(fake.requests).toEqual([{ passageId: "starter" }, { text: "fresh passage" }]);
    expect(document.querySelector(".lab-review") !== null).toBe(false);
    await fake.acceptStart();
    await press("Stop");
    expect(document.querySelector<HTMLTextAreaElement>(".lab-own")?.value).toBe("fresh passage");
    expect(fake.requests.length).toBe(2);
    await render(<Harness open={false} />);
    await render(<Harness open />);
    await act(() => document.querySelector<HTMLInputElement>('input[value="own"]')?.click());
    expect(document.querySelector<HTMLTextAreaElement>(".lab-own")?.value).toBe("");
    expect(fake.requests.length).toBe(2);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("a held Enter never starts another attempt when a keyboard connection drops", async () => {
  const fake = fakeLab({ refusal: "connection_lost" });
  try {
    await mount(<Harness open />);
    await press("Start listening");
    const repeat = new window.KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true });
    await act(() => { button("Start listening")?.dispatchEvent(repeat); });
    expect(repeat.defaultPrevented).toBe(true);
    expect(document.querySelector(".lab-review")?.textContent).toContain("Review saved layout");
    expect(fake.requests).toEqual([{ passageId: "starter" }]);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("the phone shows the saved finding and earlier sessions without starting a recording", async () => {
  const fake = fakeLab({ earlier: 1 });
  let reviews = 0;
  try {
    await mount(<Harness open phone onReview={() => reviews++} />);
    expect(button("Start listening")).toBeUndefined();
    expect(document.querySelector(".lab-past")).toBeTruthy();
    const review = document.querySelector<HTMLButtonElement>(".lab-review");
    expect(review?.textContent).toContain("Layer Magic has no direct return key");
    expect(reviews).toBe(0);
    await act(() => review?.click());
    expect(reviews).toBe(1);
    expect(fake.writes).toEqual([]);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("a late reply about an earlier session cannot hide the live recording", async () => {
  const fake = fakeLab({ earlier: 1 });
  try {
    await mount(<Harness open />);
    expect(document.querySelector(".lab-review")).toBeNull();
    await act(() => document.querySelector<HTMLButtonElement>(".lab-past .sheet-close")?.click());
    expect(fake.writes).toEqual([]);
    await act(() => document.querySelector<HTMLFormElement>("dialog form")?.requestSubmit());
    expect(fake.writes).toEqual(["/api/lab/sessions/saved0/delete"]);
    await act(() => document.querySelector<HTMLDialogElement>("dialog")?.close());
    await press("Start listening");
    await fake.acceptStart();
    expect(document.querySelector(".lab-listening")).toBeTruthy();
    await fake.deleteReply();
    expect(document.querySelector(".lab-listening")).toBeTruthy();
    expect(button("Start listening")).toBeUndefined();
  } finally {
    fake.fetch.mockRestore();
  }
});

test("the fourth recording is reachable and stays until its own deletion succeeds", async () => {
  const fake = fakeLab({ earlier: 4 });
  try {
    await mount(<Harness open />);
    const rows = () => document.querySelectorAll(".lab-past-row").length;
    const last = () => document.querySelector<HTMLButtonElement>(".lab-past li:last-child .sheet-close");
    expect(rows()).toBe(3);
    await press("Show 1 more");
    expect(rows()).toBe(4);
    expect(document.activeElement).toBe(document.querySelector(".lab-past li:last-child .lab-past-row"));
    expect(last()?.getAttribute("aria-label")).toContain("Delete Starter from");
    await act(() => last()?.click());
    expect(document.querySelector("dialog")?.textContent).toContain("typed text");
    expect(document.activeElement?.textContent).toBe("Not now");
    await act(() => document.querySelector<HTMLButtonElement>("dialog footer .sheet-action")?.click());
    expect(rows()).toBe(4);
    expect(fake.writes).toEqual([]);
    await act(() => last()?.click());
    await act(() => document.querySelector<HTMLFormElement>("dialog form")?.requestSubmit());
    expect(fake.writes).toEqual(["/api/lab/sessions/saved3/delete"]);
    expect(rows()).toBe(4);
    expect(last()?.disabled).toBe(true);
    await fake.deleteReply();
    expect(rows()).toBe(3);
    expect(document.querySelector("dialog")).toBeNull();
    expect(last()?.disabled).toBe(false);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("a refused deletion keeps the recording available for a retry", async () => {
  const fake = fakeLab({ earlier: 1 });
  try {
    await mount(<Harness open />);
    await act(() => document.querySelector<HTMLButtonElement>(".lab-past .sheet-close")?.click());
    await act(() => document.querySelector<HTMLFormElement>("dialog form")?.requestSubmit());
    await fake.deleteReply(Response.json({ error: { code: "busy", message: "The recording is in use." } }, { status: 409 }));
    expect(document.body.textContent).toContain("The recording is in use.");
    expect(button("Try again")?.textContent).toBeUndefined();
    expect(fake.requests).toEqual([]);
    expect(document.querySelectorAll(".lab-past-row").length).toBe(1);
    expect(document.querySelector<HTMLButtonElement>(".lab-past .sheet-close")?.disabled).toBe(false);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("a late list still shows new results without bringing a deleted recording back", async () => {
  const fake = fakeLab({ earlier: 1, delayReload: true });
  try {
    const { render } = await mount(<Harness open />);
    await render(<Harness open={false} />);
    await render(<Harness open />);
    await act(() => document.querySelector<HTMLButtonElement>(".lab-past .sheet-close")?.click());
    await act(() => document.querySelector<HTMLFormElement>("dialog form")?.requestSubmit());
    await fake.deleteReply();
    expect(document.querySelectorAll(".lab-past-row").length).toBe(0);
    await fake.finishReload();
    expect(document.querySelectorAll(".lab-past-row").length).toBe(1);
    expect(document.querySelector(".lab-past-row")?.textContent).toContain("Results");
  } finally {
    fake.fetch.mockRestore();
  }
});

test("the lab focuses its heading and waits for the available passages before offering to record", async () => {
  const fake = fakeLab({ delayedPassages: true });
  try {
    await mount(<Harness open />);
    expect(document.activeElement?.textContent).toBe("Typing lab");
    expect(button("Start listening")).toBeUndefined();
    expect(fake.writes).toEqual([]);
    await fake.loadPassages();
    expect(button("Start listening")?.disabled).toBe(false);
    const own = document.querySelector<HTMLInputElement>('input[type="radio"][value="own"]');
    expect(own).toBeTruthy();
    await act(async () => own?.click());
    expect(button("Start listening")?.disabled).toBe(true);
    await type('textarea[aria-label="Your own text"]', "A second synthetic passage.");
    expect(button("Start listening")?.disabled).toBe(false);
    expect(fake.writes).toEqual([]);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("closing and reopening during a start discards that capture without starting another", async () => {
  const fake = fakeLab();
  try {
    const { render } = await mount(<Harness open />);
    const start = button("Start listening");
    expect(start).toBeDefined();
    await act(async () => { start?.click(); start?.click(); });
    await render(<Harness open={false} />);
    await render(<Harness open />);
    await fake.acceptStart();
    expect(fake.writes).toEqual(["/api/lab/daily/recording", "/api/lab/recording/cancel"]);
    expect(document.querySelector(".lab-listening")).toBeNull();
    expect(button("Start listening")?.disabled).toBe(false);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("if a discard after closing the lab fails, reopening offers a retry before another start", async () => {
  const fake = fakeLab({ failCancel: true });
  try {
    const { render } = await mount(<Harness open />);
    await press("Start listening");
    await render(<Harness open={false} />);
    await fake.acceptStart();
    await fake.failCancel();
    await render(<Harness open />);
    expect(document.body.textContent).toContain("may still be recording");
    expect(button("Start listening")?.disabled).toBe(true);
    await press("Stop and discard that recording");
    expect(fake.writes).toEqual(["/api/lab/daily/recording", "/api/lab/recording/cancel", "/api/lab/recording/cancel"]);
    expect(button("Start listening")?.disabled).toBe(false);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("losing focus during startup discards the late recording", async () => {
  const fake = fakeLab();
  try {
    await mount(<Harness open />);
    await press("Start listening");
    await act(async () => { window.dispatchEvent(new Event("blur")); });
    await fake.acceptStart();
    expect(fake.writes).toEqual(["/api/lab/daily/recording", "/api/lab/recording/cancel"]);
    expect(document.querySelector(".lab-listening")).toBeNull();
  } finally {
    fake.fetch.mockRestore();
  }
});

test("a hold moves on only at the requested tap and leaves the first word intact", async () => {
  const fake = fakeLab();
  try {
    await mount(<Harness open />);
    await press("Start listening");
    await fake.acceptStart({ ...starter, steps: [{ kind: "hold", key: "s", then: "j" }, { kind: "text", text: "desk" }] });
    const input = document.querySelector<HTMLTextAreaElement>(".lab-typing");
    expect(document.activeElement).toBe(input);
    await type(".lab-typing", "m");
    await act(async () => { input?.dispatchEvent(new KeyboardEvent("keyup", { key: "m", bubbles: true })); });
    expect(document.querySelector(".lab-instruction")?.textContent).toContain("Hold S and tap J");
    await type(".lab-typing", "mJ");
    await act(async () => { input?.dispatchEvent(new KeyboardEvent("keyup", { key: "J", bubbles: true })); });
    expect(document.querySelector(".lab-passage-done")?.textContent).toBe("");
    await type(".lab-typing", "mJdex");
    expect(document.querySelector(".lab-mismatch")?.textContent).toBe("s");
    await type(".lab-typing", "mJdesk");
    expect(document.querySelector(".lab-mismatch")).toBeNull();
    await act(async () => { window.dispatchEvent(new Event("blur")); input?.blur(); });
    expect(fake.typed).toEqual(["mJdesk"]);
    expect(fake.writes).toEqual(["/api/lab/daily/recording", "/api/lab/recording/stop"]);
    expect(button("Start listening")?.disabled).toBe(false);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("a lost Stop reply keeps a recovery action visible and blocks a new recording", async () => {
  const fake = fakeLab({ loseStop: true });
  try {
    await mount(<Harness open />);
    await press("Start listening");
    await fake.acceptStart();
    await type(".lab-typing", "desk");
    await press("Stop");
    expect(fake.typed).toEqual(["desk"]);
    expect(document.body.textContent).toContain("may still be recording");
    expect(button("Start listening")?.disabled).toBe(true);
    await press("Stop and discard that recording");
    expect(button("Start listening")?.disabled).toBe(false);
  } finally {
    fake.fetch.mockRestore();
  }
});

test("finishing a passage auto-stops and automatically presents the readout without clicking Stop", async () => {
  const session = {
    id: "typ_auto_1", layoutId: "daily", passageId: "starter",
    startedAt: 1000, endedAt: 6000, eventCount: 8, analysed: true, warnings: [],
  };
  const readout = {
    presses: 8, durationMs: 5000, passageId: "starter",
    counts: { misfireHold: 0, misfireTap: 0, typo: 0, missed: 0, double: 0 },
    fingersLead: "Left index was fastest at 95 ms.",
    fingers: [{ finger: "left-index", hand: "left" as const, keys: 8, medianMs: 95, errors: 0, typos: 0, misfires: 0 }],
    findings: [], suggestions: [], notes: [],
  };
  const calls: string[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(Object.assign(async (input: RequestInfo | URL) => {
    const path = String(input);
    calls.push(path);
    if (path === "/api/lab/daily/passages") return Response.json({ passages: [{ ...starter, text: "desk" }], canRecord: true, why: null });
    if (path === "/api/lab/daily/sessions") return Response.json({ sessions: [] });
    if (path === "/api/lab/daily/recording") return Response.json({ recording: { passage: { ...starter, text: "desk" }, startedAt: Date.now() } });
    if (path === "/api/lab/recording/stop") return Response.json({ session });
    if (path === `/api/lab/sessions/${session.id}/analyse`) return Response.json({ session, readout });
    throw new Error(`Unexpected request ${path}`);
  }, { preconnect: globalThis.fetch.preconnect }));
  try {
    await mount(<Harness open />);
    await press("Start listening");
    await type(".lab-typing", "desk");
    expect(document.body.textContent).toContain("Finished. Reading your typing");
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 420)); });
    expect(calls).toContain("/api/lab/recording/stop");
    expect(calls).toContain(`/api/lab/sessions/${session.id}/analyse`);
    expect(document.querySelector(".lab-panel")?.textContent).toContain("What your hands do");
    expect(document.querySelector(".lab-panel")?.textContent).toContain("Left index was fastest at 95 ms.");
  } finally {
    fetchSpy.mockRestore();
  }
});
