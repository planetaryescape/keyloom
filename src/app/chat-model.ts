// Where the app gets its model (19): the provider is chosen by the --provider flag, then the
// KEYLOOM_PROVIDER variable, then the data directory's config, then the first provider that has a
// credential. Keys come from the environment, or from the system key store when keyloom saved one there (D-496); the
// environment wins. Neither the key nor any part but its last four characters leaves this process.
import { baseURL, configuredURL, endpointKey, OPENAI_URL, updateEndpointKey } from "./openai-endpoint.ts";
import { type AgentModel } from "../agent/model.ts";
import { DEFAULT_EFFORT, anthropicModel, clientFromEnv, openRouterClientFromEnv } from "../agent/anthropic-model.ts";
import { LOGIN_HINT } from "../agent/codex/errors.ts";
import { checkCodexLogin } from "../agent/codex/login.ts";
import { DEFAULT_MODELS, PROVIDERS, type ProviderId, isProviderId } from "../agent/provider.ts";
import { type AgentConfig, readAgentConfig, writeAgentConfig } from "./agent-config.ts";
import { type CredentialSource, type StoreKind, credentials } from "./credentials.ts";
import { codexSignIn, type CodexSignInState } from "./codex-signin.ts";
import { canInstall } from "./tool-install.ts";
import { ModelError, UsageError } from "./errors.ts";

type Env = Record<string, string | undefined>;

export type ModelChoice = {
  /** From `--provider`; wins over everything else. */
  provider?: ProviderId;
  /** A conversation's own model, when it is continuing one (D-111). */
  model?: string;
  endpoint?: string;
};

const MISSING: Record<"anthropic" | "openrouter", string> = {
  anthropic: "ANTHROPIC_API_KEY is not set and no Anthropic key is saved. Save one with `keyloom provider key set anthropic`, or set ANTHROPIC_API_KEY, for example: op run -- keyloom chat <layout>",
  openrouter: "OPENROUTER_API_KEY is not set and no OpenRouter key is saved. Save one with `keyloom provider key set openrouter`, or set OPENROUTER_API_KEY, for example: op run -- keyloom chat <layout> --provider openrouter",
};

const hasEnv = (env: Env, name: string) => Boolean(env[name]?.trim());

/** The providers whose key is in the environment, in the order the default is picked. */
export function keyedProviders(env: Env = process.env): ProviderId[] {
  return PROVIDERS.filter((p) => (p === "anthropic" ? clientFromEnv(env) !== null : p === "openrouter" ? hasEnv(env, "OPENROUTER_API_KEY") : false));
}

function envProvider(env: Env): ProviderId | undefined {
  const value = env.KEYLOOM_PROVIDER?.trim();
  if (!value) return undefined;
  if (!isProviderId(value)) throw new UsageError(`KEYLOOM_PROVIDER is "${value}"; use one of ${PROVIDERS.join(", ")}`);
  return value;
}

/** The provider named by the flag, the variable or the config, before any credential is looked at. */
const explicitProvider = (choice: ModelChoice, config: AgentConfig, env: Env): ProviderId | undefined => choice.provider ?? envProvider(env) ?? config.provider;

/** Which provider this message uses, and where that came from. Throws a missing_key ModelError when nothing is set up. */
export async function chooseProvider(choice: ModelChoice, config: AgentConfig, env: Env = process.env, codexReady?: boolean): Promise<ProviderId> {
  const explicit = explicitProvider(choice, config, env);
  if (explicit) return explicit;
  const first = keyedProviders(env)[0];
  if (first) return first;
  // Asking Codex runs a process, so it is the last resort.
  if (codexReady ?? (await checkCodexLogin(env)).ready) return "codex";
  throw new ModelError(
    "missing_key",
    `No model provider is set up. Save a key with \`keyloom provider key set anthropic\`, set ANTHROPIC_API_KEY or OPENROUTER_API_KEY, or run \`codex login\`.`,
  );
}

const FAILOVER_KINDS = new Set(["usage_limit", "rate_limit", "no_credits"]);

export function fallbackAgentModel(primary: AgentModel, nextProvider: () => Promise<AgentModel | null>): AgentModel {
  let active = primary;
  return {
    get provider() { return active.provider; },
    get endpoint() { return active.endpoint; },
    get model() { return active.model; },
    get effort() { return active.effort; },
    classifyError(err) { return active.classifyError(err); },
    async run(request) {
      try {
        return await active.run(request);
      } catch (err) {
        const known = active.classifyError(err);
        if (active !== primary || !known || !FAILOVER_KINDS.has(known.kind) || request.signal?.aborted) throw err;
        const backup = await nextProvider();
        if (!backup || request.signal?.aborted) throw err;
        active = backup;
        return active.run(request);
      }
    },
  };
}

async function instantiateModel(
  provider: ProviderId,
  config: AgentConfig,
  choice: ModelChoice,
  env: Env,
): Promise<AgentModel> {
  const model = choice.model ?? (config.provider === undefined || config.provider === provider ? config.model : undefined) ?? DEFAULT_MODELS[provider];
  const effort = config.effort;
  const opts = { model, ...(effort ? { effort } : {}) };
  switch (provider) {
    case "anthropic": {
      const client = clientFromEnv(env);
      if (!client) throw new ModelError("missing_key", MISSING.anthropic);
      return anthropicModel(client, opts);
    }
    case "openrouter": {
      const client = openRouterClientFromEnv(env);
      if (!client) throw new ModelError("missing_key", MISSING.openrouter);
      return anthropicModel(client, { ...opts, provider: "openrouter" });
    }
    case "openai": {
      const endpoint = baseURL(choice.endpoint ?? config.openai?.endpoint ?? env.KEYLOOM_OPENAI_BASE_URL ?? OPENAI_URL);
      const auth = await endpointKey(endpoint, env);
      if (!auth && endpoint === OPENAI_URL) throw new ModelError("missing_key", "Add an OpenAI API key in Settings or choose a local endpoint.");
      const { openAIModel } = await import("../agent/openai-model.ts");
      return openAIModel(endpoint, choice.model ?? config.openai?.model ?? model, auth?.key ?? null);
    }
    case "codex": {
      const login = await checkCodexLogin(env);
      if (!login.ready) {
        throw new ModelError("missing_key", login.reason === "not_installed" ? "The Codex CLI is not installed. Install it, then run `codex login`." : `Codex is not signed in. ${LOGIN_HINT}`);
      }
      const { codexModel } = await import("../agent/codex-model.ts");
      return codexModel({ ...opts, env });
    }
  }
}

export async function defaultAgentModel(dataDir: string, choice: ModelChoice = {}, baseEnv: Env = process.env): Promise<AgentModel> {
  const config = readAgentConfig(dataDir);
  const env = await credentials().envFor(baseEnv, explicitProvider(choice, config, baseEnv));
  const provider = await chooseProvider(choice, config, env);
  const primary = await instantiateModel(provider, config, choice, env);
  const locked = choice.provider !== undefined || envProvider(env) !== undefined || choice.model !== undefined;
  const backup = config.backup;
  if (locked || !backup || !config.provider || backup === provider || (backup === "openai" && !config.openai)) return primary;
  return fallbackAgentModel(primary, async () => {
    const backupEnv = await credentials().envFor(baseEnv, backup);
    try {
      return await instantiateModel(backup, config, {}, backupEnv);
    } catch (error) {
      if (error instanceof ModelError || error instanceof UsageError) return null;
      throw error;
    }
  });
}

export type ProviderStatus = {
  backup?: ProviderId | undefined;
  /** What the next new conversation would use; null when nothing is set up. */
  active: { provider: ProviderId; model: string; effort: string } | null;
  /** What outranks the config file, so a choice made in the picker would not apply; null when nothing does. */
  lockedBy: "--provider" | "KEYLOOM_PROVIDER" | null;
  /** Where a pasted key can be saved; null on a computer with none, where only the environment works. */
  keyStore: StoreKind | null;
  /** A `codex login` keyloom started and is waiting on. */
  codexSignIn: CodexSignInState;
  providers: Array<{
    id: ProviderId; endpoint?: string; label: string; defaultModel: string; ready: boolean; setup: string; command: string;
    codexAuth?: "chatgpt" | "api_key" | undefined;
    /** Where the key comes from and its last four characters; null for Codex and for a provider with no key. */
    credential: CredentialSource | null;
    /** False only for Codex when its CLI is not on this computer, so signing in can't be offered. */
    installed: boolean;
    /** True when keyloom can install the missing Codex CLI with Homebrew here, through the install job (R3-24). */
    canInstall: boolean;
  }>;
};

const SETUP: Record<ProviderId, { label: string; setup: string; command: string }> = {
  anthropic: { label: "Anthropic API key", setup: "Save a key with `keyloom provider key set anthropic`, or start keyloom with ANTHROPIC_API_KEY set.", command: "ANTHROPIC_API_KEY=<your key> keyloom serve" },
  openrouter: { label: "OpenRouter API key", setup: "Save a key with `keyloom provider key set openrouter`, or start keyloom with OPENROUTER_API_KEY set.", command: "OPENROUTER_API_KEY=<your key> keyloom serve" },
  openai: { label: "OpenAI compatible", setup: "Choose a Chat Completions base URL and model in Settings.", command: "keyloom provider use openai --base-url http://localhost:11434/v1 --model MODEL" },
  codex: { label: "Codex", setup: "Sign in once with the Codex CLI, then start keyloom.", command: "codex login" },
};

/** For the chat panel: which provider answers, and what each one still needs. Never throws on a missing credential. */
export async function providerStatus(dataDir: string, choice: ModelChoice = {}, baseEnv: Env = process.env): Promise<ProviderStatus> {
  // The store reads and `codex login status` don't depend on each other; Codex needs only CODEX_API_KEY and its binary from baseEnv.
  const [env, sources, codex, keyStore] = await Promise.all([credentials().env(baseEnv), credentials().sources(baseEnv), checkCodexLogin(baseEnv), credentials().usableStore()]);
  const config = readAgentConfig(dataDir);
  const ready = new Set<ProviderId>(keyedProviders(env));
  if (codex.ready) ready.add("codex");
  const endpoint = configuredURL(config.openai?.endpoint ?? env.KEYLOOM_OPENAI_BASE_URL);
  const selected = explicitProvider(choice, config, env) === "openai";
  const auth = endpoint && (config.openai || env.KEYLOOM_OPENAI_API_KEY || env.KEYLOOM_OPENAI_BASE_URL || selected)
    ? await endpointKey(endpoint, env) : null;
  if (auth || (endpoint && endpoint !== OPENAI_URL)) ready.add("openai");
  let active: ProviderStatus["active"] = null;
  try {
    const provider = await chooseProvider(choice, config, env, codex.ready);
    const model = (config.provider === undefined || config.provider === provider ? config.model : undefined) ?? DEFAULT_MODELS[provider];
    // An explicit choice with no credential is still shown as active: the panel then says what is missing.
    active = provider === "openai"
      ? { provider, model: config.openai?.model ?? model, effort: "default" }
      : { provider, model, effort: config.effort ?? DEFAULT_EFFORT };
  } catch (err) {
    if (!(err instanceof ModelError)) throw err;
  }
  const lockedBy = choice.provider ? "--provider" : hasEnvProvider(env) ? "KEYLOOM_PROVIDER" : null;
  const codexMissing = !codex.ready && codex.reason === "not_installed";
  // The same PATH the Codex check read, so a test's environment decides it too.
  const brewHere = codexMissing && canInstall({ has: (bin) => Bun.which(bin, { PATH: baseEnv.PATH ?? "" }) !== null });
  return {
    backup: lockedBy === null && config.provider && config.backup !== config.provider ? config.backup : undefined,
    active, lockedBy, keyStore, codexSignIn: codexSignIn().current(),
    providers: PROVIDERS.map((id) => ({
      id, ...(id === "openai" && endpoint ? { endpoint } : {}),
      defaultModel: id === "openai" ? config.openai?.model ?? DEFAULT_MODELS[id] : DEFAULT_MODELS[id], ready: ready.has(id), ...SETUP[id],
      ...(id === "codex" && codex.ready && codex.auth ? { codexAuth: codex.auth } : {}),
      credential: id === "openai" ? auth ? { source: auth.source, last4: auth.key.length >= 12 ? auth.key.slice(-4) : "••••" } : null : id === "codex" ? null : sources[id],
      installed: id !== "codex" || !codexMissing,
      canInstall: id === "codex" && brewHere,
    })),
  };
}

// A bad KEYLOOM_PROVIDER already surfaces as a UsageError from chooseProvider; the lock only needs to know whether a valid one is set.
const hasEnvProvider = (env: Env): boolean => isProviderId(env.KEYLOOM_PROVIDER?.trim());

/** The picker's save: validated by the caller's schema, written to the data directory's config, and applied from the next conversation (D-111). */
export async function chooseNextProvider(dataDir: string, choice: { provider: ProviderId; backup?: ProviderId | undefined; model?: string | undefined; endpoint?: string | undefined; apiKey?: string | undefined; forgetKey?: boolean | undefined }, current: ModelChoice = {}, env: Env = process.env): Promise<ProviderStatus> {
  if (choice.backup === choice.provider) throw new UsageError("Choose a different provider as the backup.");
  const backup = choice.backup && (await providerStatus(dataDir, current, env)).providers.find(p => p.id === choice.backup);
  if (choice.backup && !backup?.ready) throw new UsageError("Connect the backup provider first or choose No backup.");
  if (choice.provider === "openai") {
    const saved = readAgentConfig(dataDir).openai;
    const endpoint = baseURL(choice.endpoint ?? saved?.endpoint ?? env.KEYLOOM_OPENAI_BASE_URL ?? OPENAI_URL);
    const model = choice.model?.trim() || (saved?.endpoint === endpoint ? saved.model : undefined) || (endpoint === OPENAI_URL ? DEFAULT_MODELS.openai : "");
    if (!model) throw new UsageError("Enter the model ID used by this endpoint.");
    const key = choice.apiKey?.trim();
    if (endpoint === OPENAI_URL && !key && !choice.forgetKey && !await endpointKey(endpoint, env)) {
      throw new UsageError("Enter an OpenAI API key or use a server that accepts requests without a key.");
    }
    await updateEndpointKey(endpoint, key, choice.forgetKey === true, env);
    writeAgentConfig(dataDir, { provider: "openai", backup: choice.backup, openai: { endpoint, model } });
  } else {
    if (choice.endpoint || choice.apiKey || choice.forgetKey) throw new UsageError("Only the OpenAI compatible provider accepts endpoint options.");
    const openai = backup?.id === "openai" && backup.endpoint ? { endpoint: backup.endpoint, model: backup.defaultModel } : undefined;
    writeAgentConfig(dataDir, { ...choice, openai });
  }
  return providerStatus(dataDir, current, env);
}
