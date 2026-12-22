import { expect, spyOn, test } from "bun:test";
import { useSync, type SyncApi } from "../../src/web/sync/useSync.ts";
import { act, mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

test("two sync actions for one layout share a request until it ends, is replaced or is cancelled", async () => {
  const replies: { id: string; signal: AbortSignal; finish: () => void }[] = [];
  const route = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) === "/api/events") return new Response(null, { status: 404 });
    if (String(input) !== "/api/sync" || !init?.signal) throw new Error("Expected an abortable sync request");
    const reply = Promise.withResolvers<Response>();
    const { layoutId } = JSON.parse(String(init.body));
    replies.push({ id: layoutId, signal: init.signal, finish: () => reply.resolve(Response.json({ result: "started", boards: [] })) });
    return reply.promise;
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(route, { preconnect: globalThis.fetch.preconnect }));
  let sync!: SyncApi;
  function App() {
    sync = useSync("test");
    return null;
  }
  try {
    await mount(<App />);
    await act(async () => {
      void sync.syncNow("daily");
      void sync.syncNow("daily");
    });
    expect(replies.map((r) => r.id)).toEqual(["daily"]);
    expect(replies[0]!.signal.aborted).toBe(false);
    expect(sync.requestingLayout).toBe("daily");
    await act(async () => { void sync.syncNow("travel"); });
    expect(replies[0]!.signal.aborted).toBe(true);
    await act(async () => replies[0]!.finish());
    expect(sync.requestingLayout).toBe("travel");
    await act(async () => {
      sync.stopWaiting();
      void sync.syncNow("travel");
    });
    expect(replies[1]!.signal.aborted).toBe(true);
    expect(replies.map((r) => r.id)).toEqual(["daily", "travel", "travel"]);
    await act(async () => replies[1]!.finish());
    expect(sync.requestingLayout).toBe("travel");
    await act(async () => replies[2]!.finish());
    expect(sync.requestingLayout).toBeNull();
    await act(async () => { void sync.syncNow("travel"); });
    expect(replies).toHaveLength(4);
    await act(async () => replies[3]!.finish());
    expect(sync.requestingLayout).toBeNull();
    expect(sync.error).toBeNull();
  } finally {
    fetch.mockRestore();
  }
});
