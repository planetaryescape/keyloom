import { expect, spyOn, test } from "bun:test";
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

function fakeLab({ delayedPassages = false, failCancel = false } = {}) {
  const passages = Promise.withResolvers<Response>();
  const start = Promise.withResolvers<Response>();
  const cancel = Promise.withResolvers<Response>();
  const writes: string[] = [];
  const list = () => Response.json({ passages: [starter], canRecord: true, why: null });
  const route = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const path = String(input);
    if (init?.method === "POST") writes.push(path);
    if (path === "/api/lab/daily/passages") return delayedPassages ? passages.promise : list();
    if (path === "/api/lab/daily/sessions") return Response.json({ sessions: [] });
    if (path === "/api/lab/daily/recording") return start.promise;
    if (path === "/api/lab/recording/cancel") return failCancel && writes.filter((value) => value === path).length === 1 ? cancel.promise : Response.json({});
    throw new Error(`Unexpected lab request ${path}`);
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(route, { preconnect: globalThis.fetch.preconnect }));
  return {
    writes, fetch,
    loadPassages: () => act(async () => passages.resolve(list())),
    acceptStart: () => act(async () => start.resolve(Response.json({ recording: { passage: starter, startedAt: Date.now() } }))),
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
