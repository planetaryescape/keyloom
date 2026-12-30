import { describe, expect, test } from "bun:test";
import type { AgentModel, ModelResult } from "../../src/agent/model.ts";
import { fakeCodex } from "../helpers/fake-codex.ts";
import { chooseNextProvider, defaultAgentModel, fallbackAgentModel, providerStatus } from "../../src/app/chat-model.ts";
import { closeApp, newBlankConfig, openApp, sendMessage, showConversation } from "../../src/app/index.ts";
import { tempDir } from "../helpers/tmp.ts";

function fakeResult(text: string): ModelResult {
  return {
    messages: [{ role: "assistant", content: [{ type: "text", text }] }],
    stopReason: "end_turn",
    iterations: 1,
    usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheCreationTokens: 0 },
  };
}

describe("a backup provider chosen by the user", () => {
  const req = { system: "s", messages: [], tools: [], maxIterations: 3 };

  test("a rate limit stays on the chosen server until the user names a backup", async () => {
    const dir = tempDir();
    const codex = fakeCodex({ steps: [{ say: "Backup reply" }] });
    const env = { KEYLOOM_CODEX_BIN: codex.bin, PATH: process.env.PATH };
    const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => Response.json({}, { status: 429 }) });
    const primary = { provider: "openai" as const, endpoint: server.url.origin, model: "local" };
    try {
      await chooseNextProvider(dir, primary, {}, env);
      const limited = await defaultAgentModel(dir, {}, env);
      await expect(limited.run(req)).rejects.toThrow();
      expect(codex.record()).toBeUndefined();
      await expect(chooseNextProvider(dir, { ...primary, backup: "openai" }, {}, env)).rejects.toThrow("different");
      await expect(chooseNextProvider(dir, { ...primary, backup: "anthropic" }, {}, env)).rejects.toThrow("Connect");
      expect((await chooseNextProvider(dir, { ...primary, backup: "codex" }, {}, env)).backup).toBe("codex");
      const pinned = await defaultAgentModel(dir, { provider: "openai" }, env);
      await expect(pinned.run(req)).rejects.toThrow();
      expect(codex.record()).toBeUndefined();
      const allowed = await defaultAgentModel(dir, {}, env);
      await allowed.run({ ...req, messages: [{ role: "user", content: [{ type: "text", text: "Test" }] }] });
      expect(allowed.provider).toBe("codex");
      expect(codex.record()).toBeDefined();
      await chooseNextProvider(dir, primary, {}, env);
      expect((await providerStatus(dir, {}, env)).backup).toBeUndefined();
    } finally {
      server.stop(true);
    }
  });

  test("fails over from usage_limit to the selected backup provider and updates provider metadata", async () => {
    const primary: AgentModel = {
      provider: "codex",
      model: "gpt-6.2-sol",
      effort: "medium",
      async run() { throw new Error("quota spent"); },
      classifyError() { return { kind: "usage_limit", message: "ChatGPT allowance exhausted" }; },
    };
    const backup: AgentModel = {
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      effort: "medium",
      async run() { return fakeResult("from backup"); },
      classifyError() { return null; },
    };
    const model = fallbackAgentModel(primary, async () => backup);

    const result = await model.run(req);
    expect(model.provider).toBe("anthropic");
    expect(model.model).toBe("claude-sonnet-5-5");
    expect(result.messages[0]?.content[0]).toEqual({ type: "text", text: "from backup" });
  });

  test("persists the backup provider and model on the conversation for follow-up turns", async () => {
    const app = openApp({ dataDir: tempDir() });
    try {
      const { config } = await newBlankConfig(app, { board: "zsa/moonlander", name: "Failover test" });
      const primary: AgentModel = {
        provider: "codex",
        model: "gpt-6.2-sol",
        effort: "medium",
        async run() { throw new Error("quota spent"); },
        classifyError() { return { kind: "usage_limit", message: "ChatGPT allowance exhausted" }; },
      };
      const backup: AgentModel = {
        provider: "anthropic",
        model: "claude-sonnet-5-5",
        effort: "medium",
        async run() { return fakeResult("from backup"); },
        classifyError() { return null; },
      };
      const model = fallbackAgentModel(primary, async () => backup);
      const first = await sendMessage(app, config.id, { message: "Move Escape closer", model });
      expect(first.provider).toBe("anthropic");
      expect(first.model).toBe("claude-sonnet-5-5");

      const saved = showConversation(app, first.conversationId);
      expect(saved.conversation.provider).toBe("anthropic");
      expect(saved.conversation.model).toBe("claude-sonnet-5-5");

      const second = await sendMessage(app, config.id, {
        conversationId: first.conversationId,
        message: "Thanks, now check my thumbs",
        model: backup,
      });
      expect(second.provider).toBe("anthropic");
      expect(second.model).toBe("claude-sonnet-5-5");
    } finally {
      closeApp(app);
    }
  });

  test("does not fail over on non-quota errors or aborted requests", async () => {
    let calledBackup = false;
    const primary: AgentModel = {
      provider: "codex",
      model: "gpt-6.2-sol",
      effort: "medium",
      async run() { throw new Error("bad request"); },
      classifyError() { return { kind: "request", message: "Malformed input" }; },
    };
    const model = fallbackAgentModel(primary, async () => {
      calledBackup = true;
      return null;
    });
    await expect(model.run(req)).rejects.toThrow("bad request");
    expect(calledBackup).toBe(false);
  });
});
