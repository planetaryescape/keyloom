import { ParseError } from "eventsource-parser";
import { EventSourceParserStream } from "eventsource-parser/stream";
import { z } from "zod";
import { AWAITING_ANSWER, emptyUsage, type AgentModel, type ContentBlock, type ModelErrorKind, type ModelMessage, type ModelRequest, type ModelResult } from "./model.ts";

class EndpointError extends Error {
  constructor(readonly kind: ModelErrorKind, message: string) { super(message); }
}

const callPart = z.object({
  index: z.number().int().nonnegative().optional(),
  id: z.string().nullish(),
  function: z.object({ name: z.string().nullish(), arguments: z.string().nullish() }).optional(),
});
const part = z.object({ content: z.string().nullish(), tool_calls: z.array(callPart).nullish(), refusal: z.string().nullish() });
const chunk = z.object({
  choices: z.array(z.object({ delta: part.optional(), message: part.optional(), finish_reason: z.string().nullish() })),
  usage: z.object({ prompt_tokens: z.number().int().nonnegative(), completion_tokens: z.number().int().nonnegative() }).nullish(),
});

function wire(messages: ModelMessage[]) {
  const out: object[] = [];
  for (const message of messages) {
    if (message.role === "assistant") {
      const text = message.content.flatMap(b => b.type === "text" ? [b.text] : []).join("");
      const calls = message.content.flatMap(b => b.type === "tool_use" ? [{
        id: b.id, type: "function", function: { name: b.name, arguments: JSON.stringify(b.input) },
      }] : []);
      out.push({ role: "assistant", content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
    } else {
      for (const b of message.content) {
        if (b.type === "tool_result") out.push({ role: "tool", tool_call_id: b.tool_use_id, content: b.content });
      }
      for (const b of message.content) if (b.type === "text") out.push({ role: "user", content: b.text });
    }
  }
  return out;
}

async function* events(response: Response) {
  if (response.headers.get("content-type")?.includes("application/json")) {
    yield chunk.parse(await response.json());
    return;
  }
  if (!response.body) throw new EndpointError("connection", "The model returned no reply.");
  const stream = response.body.pipeThrough(new TextDecoderStream()).pipeThrough(new EventSourceParserStream({ maxBufferSize: 1_048_576 }));
  for await (const event of stream) {
    if (event.data.trim() === "[DONE]") return;
    yield chunk.parse(JSON.parse(event.data));
  }
}

async function requestError(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return;
  try {
    const decoder = new TextDecoder();
    let data = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (data.length + value.length > 65_536) return;
      data += decoder.decode(value, { stream: true });
    }
    return z.object({ error: z.object({ code: z.string().nullish(), param: z.string().nullish() }) }).safeParse(JSON.parse(data + decoder.decode())).data?.error;
  } catch {
    return;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function reply(endpoint: string, key: string | null, body: object, request: ModelRequest) {
  const signal = AbortSignal.timeout(300_000);
  const send = (payload: object) => fetch(endpoint + "/chat/completions", {
    method: "POST", redirect: "error", signal: request.signal ? AbortSignal.any([request.signal, signal]) : signal,
    headers: { "Content-Type": "application/json", ...(key ? { Authorization: "Bearer " + key } : {}) },
    body: JSON.stringify(payload),
  });
  let response = await send({ ...body, stream_options: { include_usage: true } });
  for (let attempt = 0; response.status === 400; attempt++) {
    const error = await requestError(response);
    if (error?.code === "context_length_exceeded") {
      throw new EndpointError("context_full", "This conversation is too long for the model to read in one go.");
    }
    if (attempt > 0 || (error?.param !== "stream_options" && error?.param !== "stream_options.include_usage")) break;
    response = await send(body);
  }
  if (!response.ok) {
    if (!response.bodyUsed) await response.body?.cancel();
    const code = response.status;
    const kind = code === 401 ? "auth" : code === 403 ? "permission" : code === 429 ? "rate_limit" : code >= 500 ? "server" : "request";
    throw new EndpointError(kind, `The model server returned HTTP ${code}. Check the base URL, model and API key in Settings.`);
  }
  let text = "";
  let reason = "";
  const calls = new Map<number, { id: string; name: string; args: string }>();
  const usage = emptyUsage();
  for await (const event of events(response)) {
    if (event.usage) {
      usage.inputTokens = event.usage.prompt_tokens;
      usage.outputTokens = event.usage.completion_tokens;
    }
    const choice = event.choices[0];
    if (!choice) continue;
    const delta = choice.delta ?? choice.message;
    if (delta?.content) {
      text += delta.content;
      request.onText?.(delta.content);
    }
    if (choice.finish_reason && reason !== "content_filter") reason = choice.finish_reason;
    if (delta?.refusal) reason = "content_filter";
    for (const [i, value] of (delta?.tool_calls ?? []).entries()) {
      const index = value.index ?? i;
      const call = calls.get(index) ?? { id: "", name: "", args: "" };
      call.id += value.id ?? "";
      call.name += value.function?.name ?? "";
      call.args += value.function?.arguments ?? "";
      calls.set(index, call);
    }
  }
  if (!reason) throw new EndpointError("connection", "The reply ended early. Check the model server and try again.");
  const blocks: ContentBlock[] = text ? [{ type: "text", text }] : [];
  if (reason === "length" || reason === "content_filter") return { blocks, usage, stop: reason === "length" ? "max_tokens" : "refusal" };
  if (!["stop", "tool_calls"].includes(reason) || (!calls.size && (!text.trim() || reason === "tool_calls"))) {
    throw new EndpointError("request", "Choose a model that supports Chat Completions and function calls.");
  }
  const ids = new Set<string>();
  for (const [, call] of [...calls].sort(([a], [b]) => a - b)) {
    if (!call.id || !call.name || ids.has(call.id)) throw new EndpointError("request", "The model returned an invalid tool call.");
    ids.add(call.id);
    blocks.push({ type: "tool_use", id: call.id, name: call.name, input: JSON.parse(call.args || "{}") });
  }
  return { blocks, usage, stop: calls.size ? "tool_use" : "end_turn" };
}

export function openAIModel(endpoint: string, model: string, key: string | null): AgentModel {
  return {
    provider: "openai", endpoint, model, effort: "default",
    classifyError: (error) => error instanceof EndpointError ? { kind: error.kind, message: error.message } : null,
    async run(request) {
      const tools = request.tools.map(t => ({
        type: "function", function: { name: t.name, description: t.description, parameters: z.toJSONSchema(t.inputSchema, { io: "input", unrepresentable: "any" }) },
      }));
      const messages: ModelMessage[] = [];
      const usage = emptyUsage();
      for (let iterations = 1; iterations <= request.maxIterations; iterations++) {
        request.signal?.throwIfAborted();
        const result = await reply(endpoint, key, {
          model, stream: true, messages: [{ role: "system", content: request.system }, ...wire([...request.messages, ...messages])],
          ...(tools.length ? { tools } : {}),
        }, request).catch(error => {
          request.signal?.throwIfAborted();
          if (error instanceof EndpointError) throw error;
          if (error instanceof ParseError && error.type === "max-buffer-size-exceeded") throw new EndpointError("request", "The model server sent a streaming event that was too large.");
          if (error instanceof SyntaxError || error instanceof z.ZodError) throw new EndpointError("request", "The server returned an invalid Chat Completions reply.");
          throw new EndpointError("connection", "Could not read the model reply. Check the server and base URL.");
        });
        usage.inputTokens += result.usage.inputTokens;
        usage.outputTokens += result.usage.outputTokens;
        messages.push({ role: "assistant", content: result.blocks });
        for (const b of result.blocks) if (b.type === "text") request.onPublicMessage?.({ id: "public_" + iterations, kind: result.stop === "end_turn" ? "answer" : "working_note", text: b.text });
        if (result.stop !== "tool_use") return { messages, usage, iterations, stopReason: result.stop };
        const results: ContentBlock[] = [];
        let pending: ModelResult["pending"];
        let finished = false;
        for (const call of result.blocks) {
          if (call.type !== "tool_use") continue;
          request.signal?.throwIfAborted();
          const tool = request.tools.find(t => t.name === call.name);
          const base = { type: "tool_result" as const, tool_use_id: call.id };
          if (finished || pending || !tool) {
            results.push({ ...base, is_error: true, content: !tool ? "Unknown tool." : "The turn ended before this call." });
          } else if (tool.pauses && tool.inputSchema.safeParse(call.input).success) {
            pending = { id: call.id, name: call.name, input: call.input };
            request.onPause?.();
          } else {
            try {
              results.push({ ...base, content: await tool.run(call.input, request.signal) });
              finished = tool.completes === true;
            } catch (error) {
              request.signal?.throwIfAborted();
              results.push({ ...base, is_error: true, content: error instanceof Error ? error.message : "Tool failed." });
            }
          }
        }
        if (results.length) messages.push({ role: "user", content: results });
        if (pending) return { messages, usage, iterations, stopReason: AWAITING_ANSWER, pending };
        if (finished) return { messages, usage, iterations, stopReason: "end_turn" };
      }
      return { messages, usage, iterations: request.maxIterations, stopReason: "tool_use" };
    },
  };
}
