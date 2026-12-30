import { z } from "zod";
import { clientFromEnv, openRouterClientFromEnv } from "../agent/anthropic-model.ts";
import { codexBin } from "../agent/codex/login.ts";
import type { ProviderId } from "../agent/provider.ts";
import { capture } from "../firmware/toolchain/run.ts";
import { readAgentConfig } from "./agent-config.ts";
import { credentials } from "./credentials.ts";
import { CredentialError, UsageError } from "./errors.ts";
import { baseURL, endpointKey, OPENAI_URL, validateEndpointKey } from "./openai-endpoint.ts";

type Query = {
  provider: ProviderId;
  endpoint?: string | undefined;
  apiKey?: string | undefined;
  forgetKey?: boolean | undefined;
};

const bundled = z.object({ models: z.array(z.object({ slug: z.string(), visibility: z.string() })) });
const catalog = z.object({ data: z.array(z.object({ id: z.string() })) });

async function compatibleModels(endpoint: string, key: string | undefined, signal: AbortSignal) {
  const response = await fetch(endpoint + "/models", {
    headers: key ? { Authorization: "Bearer " + key } : {},
    redirect: "error",
    signal,
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) throw new UsageError("The server refused access to its model list. Check the API key or enter a model ID.");
    throw new Error();
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 8_388_608) throw new Error();
    chunks.push(chunk);
  }
  return catalog.parse(JSON.parse(Buffer.concat(chunks).toString())).data.map(m => m.id);
}

export async function providerModels(dataDir: string, query: Query, env = process.env, signal?: AbortSignal): Promise<string[]> {
  const { provider, apiKey, forgetKey } = query;
  if (provider !== "openai" && (query.endpoint || apiKey || forgetKey)) throw new UsageError("Only OpenAI compatible servers accept endpoint options.");
  function deadline() {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(7500);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  }
  signal?.throwIfAborted();
  try {
    let ids: string[];
    if (provider === "codex") {
      const result = await capture([codexBin(env), "debug", "models", "--bundled"], { env, signal: deadline() });
      if (result.exitCode !== 0) throw new Error();
      ids = bundled.parse(JSON.parse(result.stdout)).models.filter(m => m.visibility === "list").map(m => m.slug);
    } else if (provider === "openai") {
      const endpoint = baseURL(query.endpoint ?? readAgentConfig(dataDir).openai?.endpoint ?? env.KEYLOOM_OPENAI_BASE_URL ?? OPENAI_URL);
      if (apiKey && !query.endpoint) throw new UsageError("Enter the base URL for this key.");
      validateEndpointKey(endpoint, apiKey, forgetKey === true, env);
      const key = forgetKey ? undefined : apiKey ?? (await endpointKey(endpoint, env))?.key;
      ids = await compatibleModels(endpoint, key, deadline());
    } else {
      const auth = await credentials().envFor(env, provider);
      const client = provider === "anthropic" ? clientFromEnv(auth) : openRouterClientFromEnv(auth);
      if (!client) throw new UsageError("Add an API key before listing models.");
      const page = await client.models.list({ limit: 1000 }, { signal: deadline(), maxRetries: 0 });
      ids = page.data.map(m => m.id);
    }
    const models = [...new Set(ids.filter(id => id.trim() === id && id.length > 0 && id.length <= 512 && !/\p{Cc}/u.test(id)))];
    if (models.length === 0) throw new Error();
    return models;
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof UsageError || error instanceof CredentialError) throw error;
    throw new UsageError("Keyloom could not list models. Enter a model ID or try again.");
  }
}
