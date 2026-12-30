import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { Credentials, keychainStore, useCredentials } from "../../src/app/credentials.ts";
import { providerStatus } from "../../src/app/chat-model.ts";
import { providerModels } from "../../src/app/provider-models.ts";
import { runCli } from "../../src/cli/main.ts";
import type { Io } from "../../src/cli/output.ts";
import { optionOptionApp } from "../helpers/option-option.ts";

async function cli(args: string[], stdin?: Io["stdin"]) {
  let out = "";
  let err = "";
  const io: Io = { out: (t) => void (out += t), err: (t) => void (err += t), isTTY: false, ...(stdin ? { stdin } : {}) };
  return { code: await runCli(args, io), out, err };
}

describe("keyloom provider commands", () => {
  test("provider status outputs active provider and provider list", async () => {
    const { dir } = await optionOptionApp();
    const r = await cli(["provider", "status", "--format", "table", "--data-dir", dir]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("Available providers:");
    expect(r.out).toContain("anthropic");
    expect(r.out).toContain("openrouter");
    expect(r.out).toContain("codex");

    const json = JSON.parse((await cli(["provider", "status", "--json", "--data-dir", dir])).out);
    expect(json.schema_version).toBe(1);
    expect(json.providers).toHaveLength(4);
  });

  test("provider use sets provider and model in config.json", async () => {
    const { dir } = await optionOptionApp();
    const use = await cli(["provider", "use", "openrouter", "--model", "anthropic/claude-3.5-sonnet", "--format", "table", "--data-dir", dir]);
    expect(use.code).toBe(0);
    expect(use.out).toContain("Saved openrouter (model: anthropic/claude-3.5-sonnet) as default provider in config.json.");

    const json = JSON.parse((await cli(["provider", "status", "--json", "--data-dir", dir])).out);
    expect(json.active?.provider).toBe("openrouter");
    expect(json.active?.model).toBe("anthropic/claude-3.5-sonnet");
  });

  test("provider use with invalid provider returns exit code 2", async () => {
    const { dir } = await optionOptionApp();
    const use = await cli(["provider", "use", "nonexistent-provider", "--data-dir", dir]);
    expect(use.code).toBe(2);
    expect(use.err).toContain("nonexistent-provider");
    expect(use.err).toContain("choose one of");
  });
});

describe("keyloom provider key (D-496)", () => {
  const KEY = "sk-ant-api03-Example_Key-0123456789abcdWXYZ";
  const piped = (text: string): Io["stdin"] => ({ isTTY: false, text: async () => text });

  /** An in-memory Keychain behind the real `security` command lines, and a local stand-in for Anthropic's models endpoint. */
  function world(answer: 200 | 401) {
    const items = new Map<string, string>();
    useCredentials(new Credentials(keychainStore(async (_command, args, stdin) => {
      const account = args[args.indexOf("-a") + 1] ?? "";
      if (args[0] === "find-generic-password") return items.has(account) ? { code: 0, stdout: items.get(account)! } : { code: 44, stdout: "" };
      if (args[0] === "delete-generic-password") return { code: items.delete(account) ? 0 : 44, stdout: "" };
      const words = [...(stdin ?? "").matchAll(/"([^"]*)"/g)].map((m) => m[1] ?? "");
      items.set(words[1] ?? "", words[3] ?? "");
      return { code: 0, stdout: "" };
    })));
    const seen: string[] = [];
    const api = Bun.serve({
      hostname: "127.0.0.1", port: 0,
      fetch: (request) => {
        seen.push(request.headers.get("x-api-key") ?? "");
        return answer === 200
          ? Response.json({ type: "model", id: "claude-opus-5-5", display_name: "Opus", created_at: "2026-01-01T00:00:00Z" })
          : Response.json({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, { status: 401 });
      },
    });
    const before = process.env.ANTHROPIC_BASE_URL;
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${api.port}`;
    cleanups.push(() => {
      api.stop(true);
      if (before === undefined) delete process.env.ANTHROPIC_BASE_URL;
      else process.env.ANTHROPIC_BASE_URL = before;
    });
    return { items, seen };
  }
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    useCredentials(undefined);
    for (const c of cleanups.splice(0)) c();
  });

  test("the model list deadline starts after unlock and a cancelled lookup makes no request", async () => {
    const { dir } = await optionOptionApp();
    let requests = 0;
    const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch() {
      requests++;
      return Response.json({ data: [{ id: "local" }] });
    } });
    const query = { provider: "openai" as const, endpoint: server.url.origin };
    const controller = new AbortController();
    const unlock = Promise.withResolvers<string>();
    useCredentials(new Credentials(keychainStore(async () => ({ code: 0, stdout: await unlock.promise }))));
    const timeout = spyOn(AbortSignal, "timeout");
    try {
      const lookup = providerModels(dir, query, {}, controller.signal);
      expect(timeout.mock.calls.some(([ms]) => ms === 7500)).toBe(false);
      controller.abort(new Error("cancelled while unlocking"));
      unlock.resolve("fixture-key");
      await expect(lookup).rejects.toThrow("cancelled while unlocking");
      expect(requests).toBe(0);
      expect(await providerModels(dir, query, {})).toEqual(["local"]);
      expect(timeout.mock.calls.some(([ms]) => ms === 7500)).toBe(true);
      expect(requests).toBe(1);
    } finally {
      timeout.mockRestore();
      server.stop(true);
    }
  });

  test("listing uses the supplied key only for this request and leaves the default alone", async () => {
    const w = world(200);
    const { dir } = await optionOptionApp();
    const seen: string[] = [];
    const server = Bun.serve({
      hostname: "127.0.0.1", port: 0, fetch(request) {
        seen.push([request.method, new URL(request.url).pathname, request.headers.get("authorization")].join(" "));
        return Response.json({ data: [{ id: "one" }, { id: "two" }, { id: "one" }] });
      },
    });
    try {
      const args = ["provider", "models", "openai", "--data-dir", dir, "--key-stdin", "--format", "json"];
      expect((await cli(args, piped(KEY))).code).toBe(2);
      const result = await cli([...args, "--base-url", server.url.origin + "/v1/"], piped(KEY));
      expect(result.code).toBe(0);
      expect(JSON.parse(result.out).models).toEqual(["one", "two"]);
      expect(seen).toEqual(["GET /v1/models Bearer " + KEY]);
      expect(result.out + result.err).not.toContain(KEY);
      expect(w.items.size).toBe(0);
      expect(await Bun.file(dir + "/config.json").exists()).toBe(false);
    } finally {
      server.stop(true);
    }
  });

  test("only --backup enables a backup and the next choice can clear it", async () => {
    const w = world(200);
    w.items.set("anthropic", KEY);
    const { dir } = await optionOptionApp();
    const args = ["provider", "use", "openai", "--base-url", "http://localhost:11434/v1", "--model", "local", "--data-dir", dir, "--json"];
    expect((await cli([...args, "--backup", "invalid"])).code).toBe(2);
    expect(JSON.parse((await cli([...args, "--backup", "anthropic"])).out).backup).toBe("anthropic");
    expect((await providerStatus(dir)).backup).toBe("anthropic");
    expect(JSON.parse((await cli(args)).out).backup).toBeNull();
    expect((await providerStatus(dir)).backup).toBeUndefined();
  });

  test("short local keys work across data directories without exposing the key", async () => {
    world(200);
    const { dir } = await optionOptionApp();
    const endpoint = "http://localhost:11434/v1";
    const result = await cli(["provider", "use", "openai", "--data-dir", dir, "--model", "fixture", "--base-url", endpoint, "--key-stdin", "--json"], piped("x7q"));
    expect(result.code).toBe(0);
    expect(result.out).not.toContain("x7q");
    const other = await optionOptionApp();
    const status = await providerStatus(other.dir, {}, { KEYLOOM_PROVIDER: "openai", KEYLOOM_OPENAI_BASE_URL: endpoint, KEYLOOM_CODEX_BIN: "/missing" });
    expect(status.providers.find(p => p.id === "openai")).toMatchObject({ ready: true, credential: { source: "keychain", last4: "••••" } });
  });

  test("KEYLOOM_PROVIDER alone finds the default server key saved in another data directory", async () => {
    world(200);
    const { dir } = await optionOptionApp();
    const result = await cli(["provider", "use", "openai", "--data-dir", dir, "--key-stdin", "--json"], piped(KEY));
    expect(result.code).toBe(0);
    const other = await optionOptionApp();
    const status = await providerStatus(other.dir, {}, { KEYLOOM_PROVIDER: "openai", KEYLOOM_CODEX_BIN: "/missing" });
    expect(status.providers.find(p => p.id === "openai")).toMatchObject({ ready: true, credential: { source: "keychain", last4: "WXYZ" } });
  });

  test("an invalid compatible URL leaves other providers available", async () => {
    world(200);
    const { dir } = await optionOptionApp();
    const status = await providerStatus(dir, {}, { ANTHROPIC_API_KEY: KEY, KEYLOOM_OPENAI_BASE_URL: "http://remote.example/v1", KEYLOOM_OPENAI_API_KEY: "fixture", KEYLOOM_CODEX_BIN: "/missing" });
    expect(status.active?.provider).toBe("anthropic");
    expect(status.providers.find(p => p.id === "openai")).toMatchObject({ ready: false, credential: null });
  });

  test("a compatible key belongs to one base URL and stays out of config and status", async () => {
    const w = world(200);
    const { dir } = await optionOptionApp();
    const use = (url: string, flags: string[] = []) => cli(["provider", "use", "openai", "--data-dir", dir, "--model", "fixture", "--base-url", url, "--json", ...flags], piped(KEY));
    const first = await use("https://first.example/v1/", ["--key-stdin"]);
    expect(first.code).toBe(0);
    expect(first.out).not.toContain(KEY);
    expect(await Bun.file(dir + "/config.json").text()).not.toContain(KEY);
    expect(JSON.parse(first.out).providers.at(-1).credential.last4).toBe("WXYZ");
    const second = await use("https://second.example/v1");
    expect(JSON.parse(second.out).providers.at(-1).credential).toBeNull();
    expect(w.items.size).toBe(1);
    expect((await use("https://first.example/v1", ["--forget-key"])).code).toBe(0);
    expect(w.items.size).toBe(0);
  });

  test("set checks the piped key, saves it, and status says where it came from", async () => {
    const w = world(200);
    const { dir } = await optionOptionApp();
    const set = await cli(["provider", "key", "set", "anthropic", "--format", "table", "--data-dir", dir], piped(`${KEY}\n`));
    expect(set.err).toBe("");
    expect(set.code).toBe(0);
    expect(set.out).toContain("Saved the anthropic key ending WXYZ.");
    expect(set.out).not.toContain(KEY);
    expect(w.seen).toEqual([KEY]);
    expect(w.items.get("anthropic")).toBe(KEY);

    const status = await cli(["provider", "status", "--format", "table", "--data-dir", dir]);
    expect(status.out).toContain("saved in the Keychain, ending WXYZ");
    const json = JSON.parse((await cli(["provider", "status", "--json", "--data-dir", dir])).out);
    expect(json.providers.find((p: { id: string }) => p.id === "anthropic").credential).toEqual({ source: "keychain", last4: "WXYZ" });
    expect(json.active.provider).toBe("anthropic");

    const forget = await cli(["provider", "key", "forget", "anthropic", "--format", "table", "--data-dir", dir]);
    expect(forget.code).toBe(0);
    expect(w.items.size).toBe(0);
  });

  test("a refused key exits 9 and is not saved", async () => {
    const w = world(401);
    const { dir } = await optionOptionApp();
    const set = await cli(["provider", "key", "set", "anthropic", "--data-dir", dir], piped(KEY));
    expect(set.code).toBe(9);
    expect(set.err).toContain("Anthropic refused this key.");
    expect(set.err).not.toContain(KEY);
    expect(w.items.size).toBe(0);
  });

  test("a key typed at a terminal, or a provider with no key, is a usage error", async () => {
    world(200);
    const { dir } = await optionOptionApp();
    const tty = await cli(["provider", "key", "set", "anthropic", "--data-dir", dir], { isTTY: true, text: async () => KEY });
    expect(tty.code).toBe(2);
    expect(tty.err).toContain("pipe the key in");
    expect((await cli(["provider", "key", "set", "codex", "--data-dir", dir], piped(KEY))).code).toBe(2);
  });
});
