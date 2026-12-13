import { expect, spyOn, test } from "bun:test";
import type { LabPassage } from "../../src/api/lab.ts";
import { LabStage } from "../../src/web/lab/LabScreens.tsx";
import { useLab } from "../../src/web/lab/useLab.ts";
import { act, button, mount, press, setUpDom, type } from "../helpers/dom.tsx";

await setUpDom();

const starter = { id: "starter", title: "Starter", why: "Try the main keys", text: "A synthetic practice passage." };
const fixes = { onSync: () => {}, onOpenRelease: () => {}, onOpenInputMonitoring: () => {} };

function Harness({ open, onClose = () => {} }: { open: boolean; onClose?: () => void }) {
  const lab = useLab("token", "daily", open);
  return open ? <LabStage lab={lab} boardName="Moonlander" phone={false} onClose={onClose} onType={() => {}} fixes={fixes} /> : null;
}

function fakeLab({ delayedPassages = false, failCancel = false, loseStop = false } = {}) {
  const passages = Promise.withResolvers<Response>();
  const start = Promise.withResolvers<Response>();
  const cancel = Promise.withResolvers<Response>();
  const writes: string[] = [];
  const typed: string[] = [];
  const list = () => Response.json({ passages: [starter], canRecord: true, why: null });
  const route = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const path = String(input);
    if (init?.method === "POST") writes.push(path);
    if (path === "/api/lab/daily/passages") return delayedPassages ? passages.promise : list();
    if (path === "/api/lab/daily/sessions") return Response.json({ sessions: [] });
    if (path === "/api/lab/daily/recording") return start.promise;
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
    writes, typed, fetch,
    loadPassages: () => act(async () => passages.resolve(list())),
    acceptStart: (passage: LabPassage = starter) => act(async () => start.resolve(Response.json({ recording: { passage, startedAt: Date.now() } }))),
    failCancel: () => act(async () => cancel.resolve(Response.json({ error: { code: "unreachable", message: "The server did not answer." } }, { status: 503 }))),
  };
}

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
