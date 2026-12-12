import { createHash } from "node:crypto";
import { credentials, isKeyShaped, type KeyAccount } from "./credentials.ts";
import { CredentialError, UsageError } from "./errors.ts";

export const OPENAI_URL = "https://api.openai.com/v1";

export function baseURL(raw: string): string {
  const url = URL.parse(raw.trim());
  const local = url && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (!url || (url.protocol !== "https:" && !(url.protocol === "http:" && local)) || url.username || url.password || /[?#]/.test(url.href)) {
    throw new UsageError("Enter an HTTPS base URL or a local HTTP address. Leave out credentials, query parameters and fragments.");
  }
  const endpoint = url.href.replace(/\/+$/, "");
  if (endpoint.endsWith("/chat/completions")) throw new UsageError("Enter the base URL without /chat/completions.");
  return endpoint;
}

const account = (url: string): KeyAccount => `openai-${createHash("sha256").update(url).digest("hex")}`;

export async function endpointKey(endpoint: string, env: Record<string, string | undefined>) {
  const fromEnv = env.KEYLOOM_OPENAI_API_KEY?.trim();
  if (fromEnv && baseURL(env.KEYLOOM_OPENAI_BASE_URL || OPENAI_URL) === endpoint) return { key: fromEnv, source: "environment" as const };
  const store = credentials().store;
  if (!store) return null;
  const key = await store.read(account(endpoint)).catch(() => null);
  return key ? { key, source: store.kind } : null;
}

export async function updateEndpointKey(endpoint: string, key: string | undefined, forget: boolean, env: Record<string, string | undefined>) {
  if (!key && !forget) return;
  if (key && forget) throw new UsageError("Choose either Replace or Forget.");
  if (env.KEYLOOM_OPENAI_API_KEY?.trim() && baseURL(env.KEYLOOM_OPENAI_BASE_URL || OPENAI_URL) === endpoint) {
    throw new CredentialError("key_from_environment", "This endpoint uses KEYLOOM_OPENAI_API_KEY. Change it where keyloom starts.");
  }
  const store = credentials().store;
  if (!store || !await credentials().usableStore()) throw new CredentialError("key_store_unavailable", "No system key store is available. Set KEYLOOM_OPENAI_BASE_URL and KEYLOOM_OPENAI_API_KEY together.");
  if (key && !isKeyShaped(key)) throw new CredentialError("key_malformed", "Check that you pasted the full API key.");
  try {
    if (key) await store.write(account(endpoint), key);
    else await store.remove(account(endpoint));
  } catch {
    throw new CredentialError("key_store_failed", "The system key store could not update the API key.");
  }
}
