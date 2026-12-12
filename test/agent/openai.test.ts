import { expect, test } from "bun:test";
import { openAIModel } from "../../src/agent/openai-model.ts";
import { openApp, importLayout, getLayout, sendMessage, chooseNextProvider } from "../../src/app/index.ts";
import { baseURL, endpointKey } from "../../src/app/openai-endpoint.ts";
import { FIXTURE_DIR } from "../helpers/board.ts";
import { tempDir } from "../helpers/tmp.ts";
import { quickScript, QUICK_REQUEST } from "../helpers/refine-journey.ts";

test("the endpoint accepts local HTTP or HTTPS and a key stays on its own server", async () => {
  expect(baseURL("http://localhost:1234/v1/")).toBe("http://localhost:1234/v1");
  for (const url of ["http://example.org", "https://user@example.org", "https://example.org?key=X", "https://example.org/#x", "https://example.org/v1/chat/completions"]) {
    expect(() => baseURL(url)).toThrow();
  }
  const env = { KEYLOOM_OPENAI_API_KEY: "fixture", KEYLOOM_OPENAI_BASE_URL: "https://example.org/v1/" };
  expect(await endpointKey("https://example.org/v1", env)).toEqual({ key: "fixture", source: "environment" });
  expect(await endpointKey("https://another.example/v1", env)).toBeNull();
});

test("a streamed layout read and proposal resume on the original server after changing the default", async () => {
  const app = openApp({ dataDir: tempDir() });
  const script = quickScript();
  const requests: Array<{ model: string; stream_options?: { include_usage: boolean }; messages: { role: string; content: string; tool_call_id?: string }[] }> = [];
  const paths: string[] = [];
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(req) {
    paths.push(new URL(req.url).pathname);
    const request: (typeof requests)[number] = await req.json();
    requests.push(request);
    const step = script.shift();
    const block = typeof step === "object" ? step.blocks[0] : undefined;
    const tool = block && "tool" in block ? block : undefined;
    const args = JSON.stringify(tool?.input ?? {});
    const deltas = tool ? [
      { tool_calls: [{ index: 0, id: "call_" + requests.length, function: { name: tool.tool, arguments: args.slice(0, 5) } }] },
      { tool_calls: [{ index: 0, function: { arguments: args.slice(5) } }] },
    ] : [{ content: "Preview " }, { content: "ready." }];
    const chunks = deltas.map(delta => ({ choices: [{ delta }] }));
    const end = { choices: [{ delta: {}, finish_reason: tool ? "tool_calls" : "stop" }] };
    const usage = request.stream_options?.include_usage === true
      ? [{ choices: [], usage: { prompt_tokens: 5, completion_tokens: 3 } }]
      : [];
    return new Response([...chunks, end, ...usage].map(chunk => "data: " + JSON.stringify(chunk) + "\n\n").join("") + "data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
  } });
  try {
    const { layoutId } = await importLayout(app, { board: "zsa/moonlander", source: FIXTURE_DIR });
    const endpoint = server.url.origin + "/v1";
    await chooseNextProvider(app.dataDir, { provider: "openai", endpoint, model: "local-model" });
    const original = getLayout(app, layoutId);
    const first = await sendMessage(app, layoutId, { message: QUICK_REQUEST });
    expect(first.text).toBe("Preview ready.");
    expect(first.proposals).toHaveLength(1);
    expect(requests[0]?.stream_options?.include_usage).toBe(true);
    expect(first.usage.inputTokens).toBe(15);
    expect(first.usage.outputTokens).toBe(9);
    expect(getLayout(app, layoutId).revision.id).toBe(original.revision.id);
    expect(requests[1]?.messages.at(-1)).toMatchObject({ role: "tool", tool_call_id: "call_1" });
    expect(requests[2]?.messages.at(-1)?.content).toContain("saved as");
    await chooseNextProvider(app.dataDir, { provider: "openai", endpoint: server.url.origin + "/other", model: "other" });
    await sendMessage(app, layoutId, { conversationId: first.conversationId, message: "Explain that." });
    expect(paths).toEqual(Array(4).fill("/v1/chat/completions"));
    expect(requests.every(r => r.model === "local-model")).toBe(true);
    expect(requests[3]?.messages.at(-2)?.content).toBe("Preview ready.");
  } finally {
    server.stop(true);
    app.db.close();
  }
});

test("a broken stream cannot turn a partial answer into success", async () => {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n') });
  try {
    const model = openAIModel(server.url.origin, "fixture", null);
    await expect(model.run({ system: "", tools: [], messages: [], maxIterations: 1 })).rejects.toThrow("ended early");
  } finally {
    server.stop(true);
  }
});

test("a refusal stays a refusal when a separate stop event follows", async () => {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response(
    'data: {"choices":[{"delta":{"refusal":"No"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n',
  ) });
  try {
    const model = openAIModel(server.url.origin, "fixture", null);
    expect((await model.run({ system: "", tools: [], messages: [], maxIterations: 1 })).stopReason).toBe("refusal");
  } finally {
    server.stop(true);
  }
});

test("a server can decline usage reporting without losing the reply", async () => {
  const options: unknown[] = [];
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(req) {
    const body = await req.json();
    options.push(body.stream_options);
    if (body.stream_options) return Response.json({ error: { param: "stream_options" } }, { status: 400 });
    return Response.json({ choices: [{ message: { content: "Ready" }, finish_reason: "stop" }] });
  } });
  try {
    const model = openAIModel(server.url.origin, "fixture", null);
    const result = await model.run({ system: "", tools: [], messages: [], maxIterations: 1 });
    expect(result.stopReason).toBe("end_turn");
    expect(options).toEqual([{ include_usage: true }, undefined]);
  } finally {
    server.stop(true);
  }
});

test("oversized incomplete events and context limits have distinct, safe errors", async () => {
  const replies = [
    new Response("data: " + "x".repeat(1_048_577)),
    Response.json({ error: { code: "context_length_exceeded", message: "private test text" } }, { status: 400 }),
  ];
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => replies.shift()! });
  try {
    const model = openAIModel(server.url.origin, "fixture", null);
    const run = () => model.run({ system: "", tools: [], messages: [], maxIterations: 1 });
    await expect(run()).rejects.toThrow("too large");
    const failure = await run().then(() => null, e => model.classifyError(e));
    expect(failure?.kind).toBe("context_full");
    expect(failure?.message).not.toContain("private test text");
  } finally {
    server.stop(true);
  }
});
