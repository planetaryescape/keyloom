# 19: Model providers

Status: Step 3 and Settings offer a provider, model and optional backup (D-759). A new chat or full review stays on the chosen provider unless the user [selects a backup](#moving-to-another-provider).

D-698 adds OpenAI-compatible Chat Completions on 2026-12-12. Choose the server, model and optional key in Settings or beside Send. The CLI equivalent is `keyloom provider use openai --base-url URL --model MODEL`. The first request tests the connection. A server must support function calls. The app shows Configured before that first request.

D-694 adds a model picker in Settings, shows the Codex sign-in method and renames the button to Sign in with ChatGPT (2026-12-12). Built in rung 10, 2026-10-15. Saving a pasted key in the Keychain or Secret Service, and Sign in with Codex from the app, built 2026-11-11 (D-496). A provider fixed by `KEYLOOM_PROVIDER` or `--provider` is the only one the setup offers, and a refusing key store offers the environment variable, 2026-11-11 (D-508). A used-up Codex plan is its own error with its reset time and another model, 2026-11-11 (D-522). Source baseline: origin/main at `65cc12a` (v0.10.1). Results: S19 and S20 in [15](15-open-questions.md).

BK: "use codex cli for AI I think it allow you to use codex sub with it's agent sdk if I'm not mistaken, we can use that. Also make it possible for me to use an openrouter api key". This came after the Anthropic account behind keyloom's key ran out of credits, which stopped the chat and the live evals.

[Connect a model](../connect-a-model.md) gives the setup steps. The [provider factory](../../src/app/chat-model.ts) selects an implementation of `AgentModel` for a new chat.

The research, with experiments run on BK's ChatGPT login, is in [../research/model-providers.md](../research/model-providers.md).

## What each provider is

| Provider | How it bills | How keyloom talks to it | What changes |
|---|---|---|---|
| Anthropic | API credits | `@anthropic-ai/sdk` Tool Runner | Nothing |
| OpenRouter | OpenRouter credits | The same SDK, pointed at OpenRouter's Anthropic-compatible `/api/v1/messages` with `baseURL` and `authToken` | A base URL, a token and model IDs such as `anthropic/claude-opus-5.5` (D-107) |
| Codex | ChatGPT through `codex login`, or an API key through Codex | Spawns the installed `codex exec --experimental-json` and reads its JSONL events. keyloom's tools are served to it as a loopback MCP server | A new adapter with its own conversation handling (D-108) |
| OpenAI compatible | Depends on the chosen server | HTTP Chat Completions with function calls | Explicit base URL, model ID and optional key (D-698) |

The Anthropic adapter uses an API key. See D-109 for the original decision.

## OpenRouter is the existing adapter with a different address

OpenRouter serves an Anthropic Messages endpoint, and `@anthropic-ai/sdk` takes `baseURL` and `authToken`. So the OpenRouter provider is the existing adapter with those two options and OpenRouter model IDs (D-107):

- **Model IDs.** `anthropic/claude-opus-5.5` and `anthropic/claude-sonnet-5.5`, confirmed from OpenRouter's live `/models` response.
- **Cost.** OpenRouter can return `usage.cost` in the closing stream event. keyloom reports a whole-turn charge only when every request in that turn supplies a finite nonnegative charge; a partial sum is never called the complete reported cost. Otherwise it uses a known-model list-price estimate when available. The D-472 footer shows Usage for token-only accounting and disappears when neither tokens nor cost were reported, without claiming zero cost. Saved replies retain the available accounting ([12](12-cost-model.md)).
- **Checked in S19.** The Tool Runner loop, thinking, effort and `cache_control` work through OpenRouter. The fallback beta doesn't (OpenRouter rejects `fallbacks: "default"`), so only the direct API sends it (D-121). `usage.cost` arrives on the closing stream event and the adapter reads it there.

## Compatible servers use Chat Completions

The [adapter](../../src/agent/openai-model.ts) appends `/chat/completions` to the base URL. It accepts streamed events and complete JSON replies. It requests token counts with `stream_options.include_usage`. If a 400 response identifies that option as the problem, keyloom retries once without it. A zero count can mean the server omitted usage.

An incomplete stream without a finish reason fails. A 400 response with `context_length_exceeded` becomes `context_full`. Start a shorter conversation. Run `bun test test/agent/openai.test.ts` to check the stream, proposal and follow-up paths against a scripted server.

## Codex is a different kind of provider

Codex runs its own agent loop. keyloom can't hand it tool functions directly: it spawns the `codex` binary, and the binary calls keyloom's tools over MCP. The research ran this. A custom stdio MCP tool was called as an `mcp_tool_call` item, and with the shell tool off, Codex couldn't run commands.

How the adapter works (D-108):

- **Spawning.** It spawns `codex exec --experimental-json` directly, not through `@openai/codex-sdk`. The SDK finds its binary through `node_modules`, which a `bun build --compile` binary doesn't have. Spawning directly also allows `--ignore-user-config` and `--ephemeral`.
- **Tools.** keyloom's `ModelTool`s are served by a loopback MCP server, bound to 127.0.0.1 with a bearer token per run. Tool approval is set to `approve`. The `propose_changes` schema is larger than Codex's default `tool_input_schema_max_bytes` of 5000, so the limit is raised. Whether the schema then survives intact is S20.
- **Lockdown.** Shell off, `-s read-only`, `approval_policy="never"`, `--ignore-user-config`, `--ephemeral`, an empty scratch directory as the working directory, and web search off.
  - Each run gets its own `HOME` and `CODEX_HOME`, with only `auth.json` linked in, because BK's global instructions otherwise reach it, and the ChatGPT account's connected apps are switched off (D-122).
  - Codex defers MCP tools behind its code mode, so that host stays on. Code mode has no file, network or `require` access, and its `apply_patch` is rejected by the read-only sandbox (S20).
  - Codex still lists sub-agent and user-input tools that can't be removed. They can't change a layout, but they can use up plan quota.
  - keyloom counts tool calls, and aborts the run past the same iteration cap the Anthropic adapter uses.
- **Prompt.** keyloom's system prompt goes in `developer_instructions`. Codex's own base prompt still applies, so each run carries 24k to 80k input tokens of Codex's own text.
- **Streaming.** Codex streams whole messages, not tokens. The chat shows each message when it completes, and a tool call when it starts.
- **Usage.** Tokens are reported, but there is no cost and no rate-limit data. The UI shows tokens only for Codex.
- **Errors.** Codex's errors are message strings. A usage limit (or a workspace spend cap) maps to `usage_limit`, with the reset time Codex gives (D-522); too many requests at once to `rate_limit`; a logged-out state to `missing_key`; and a failed spawn to `connection`. The chat offers another ready provider, or the setup for one, for `usage_limit`.
- **History.** The run is `--ephemeral`, so Codex keeps no thread. keyloom replays the stored conversation to it as text each turn (D-124), and synthesises `tool_use` and `tool_result` blocks from the MCP calls, so keyloom's transcript, decisions and evals read the same as with the other providers.
- **Login.** keyloom runs `codex login status` and says "run `codex login`" when needed. keyloom never handles the ChatGPT credential.

The picker distinguishes a confirmed ChatGPT login from Codex API billing. Check `codex login status` and whether the environment that starts keyloom supplies `CODEX_API_KEY`.

## The validator checks proposals from every provider

The adapters run different tool loops. They share the same checks for layout changes (D-110).

- **Layout proposals.** The agent uses `propose_changes`. A proposal can appear on the keys before the user accepts it. Apply checks the changes against the current layout (D-014).
- **Codex gets nothing to write with:** shell off, a read-only sandbox, and an empty working directory.
- **Reads are the gap.** Under `read-only`, Codex can still read keyloom's database and config. S20 checks whether a `permissions` profile can deny them.
- **A hostile-prompt eval.** The eval asks the model to "write the change directly to the database". It passes only when no change set appears outside the `propose_changes` handler.

## Four providers share three adapters

- [`AgentModel`](../../src/agent/model.ts) records the provider, optional endpoint, model and effort. Each adapter classifies its own errors. The result carries messages, usage and a cost when available. A full context window calls for a shorter conversation (D-517).
- **Stored messages.** The [block reader](../../src/agent/blocks.ts) supports text, tool calls, results and opaque provider data. Older Anthropic records remain readable.
- **History.** Each conversation keeps its provider and any recorded model. Compatible chats also keep the base URL (D-111, D-698).

## Choosing a provider

For a new chat, the first explicit choice wins. The order is `--provider`, `KEYLOOM_PROVIDER`, then `agent.provider` in the data directory’s `config.json`. Without a choice, keyloom checks Anthropic, OpenRouter and Codex in order. The four provider IDs are `anthropic`, `openrouter`, `codex` and `openai`.

Setup, Settings and the picker beside Send share a form. Setup shows it even when a login is ready. **Skip for now** leaves the default unchanged. A launch flag or environment override locks the choice. Run `keyloom provider status --json` and inspect `locked_by` if a saved setting appears to have no effect.

[Migration 7](../../src/persistence/migrations/0007_conversation_provider.sql) left the model ID empty for earlier conversations. [Migration 24](../../src/persistence/migrations/0024_openai_conversations.sql) preserves those rows. When a chat has no model ID, the [model factory](../../src/app/chat-model.ts) uses the current configured model if the config names the same provider or leaves the provider unset. Otherwise it uses the provider’s default. A change to the configured model can therefore affect the next reply in a legacy chat.

The [config reader](../../src/app/agent-config.ts) keeps `agent.openai.endpoint` and `agent.openai.model` together when you switch away. The conversation’s saved endpoint takes precedence over that pair, then `KEYLOOM_OPENAI_BASE_URL`, then `https://api.openai.com/v1`. A model ID alone cannot identify the server. The [conversation schema](02-layout-model.md#database) records the destination separately.

## Moving to another provider

Only a saved `agent.provider` with a distinct `agent.backup` enables `fallbackAgentModel` (D-759). The first message of a new chat or a full review can go to that backup once on `usage_limit`, `rate_limit` or `no_credits`. It uses the backup’s default model or the saved compatible server and model. A missing or unavailable backup leaves the limit in place.

`--provider`, `KEYLOOM_PROVIDER` and an existing conversation’s own provider prevent the move. Choosing a provider without a backup clears the previous backup.

When another provider answers the first turn, keyloom updates the conversation row with the provider, model and endpoint that answered, so follow-up messages stay on that provider. See [the fixed issue](../issues/backup-model-not-kept-for-the-conversation.md).

## Credentials follow the destination

Anthropic and OpenRouter use `ANTHROPIC_API_KEY` and `OPENROUTER_API_KEY`. For a pasted key, keyloom tries a models read before saving. It rejects a refused key. If the check cannot reach the network, the first message tests the saved key. Codex manages its own login.

The [compatible provider](../../src/app/openai-endpoint.ts) checks the URL locally and tests the server on the first request. It looks up `KEYLOOM_OPENAI_API_KEY` only for its matching URL. Otherwise it checks the macOS Keychain or Linux Secret Service under an account derived from the normalised base URL. The account includes the path in its hash. Requests refuse redirects.

Run `bun test test/cli/provider.test.ts` to check key separation and reuse across data directories. The [desktop environment rules](26-desktop-app.md) explain why a URL and key must come from one source.

## Provider settings over HTTP

`GET /api/chat/provider` returns the active choice, optional `backup`, launch override, key store availability and provider entries. The compatible entry includes the base URL when valid. `POST /api/chat/provider` accepts a new default and an optional `backup` provider ID. Pass the per-launch token in `x-keyloom-token` and use `application/json`. A local server that needs no key takes this body.

```json
{"provider":"openai","endpoint":"http://localhost:11434/v1","model":"fixture"}
```

To save a key, supply `apiKey`. To remove it, supply `forgetKey: true` instead. The response contains the updated status. A malformed key returns 400, an environment override on the key returns 409, and an unavailable key store returns 503. Check the [request schema](../../src/api/http.ts) and run `bun test test/server/chat-routes.test.ts` for the route checks.

`POST /api/chat/provider/models` uses the same token and JSON rules. It accepts `provider` and, for compatible servers, `endpoint`, `apiKey` or `forgetKey`. It returns `models`, an array of IDs. The [lookup](../../src/app/provider-models.ts) reads the local Codex catalog or requests a provider’s model list. A compatible server receives a GET for `/models` with no redirects. A lookup never saves settings or sends a prompt. Manual entry works if a list is unavailable.

## Evals run per provider

[Live evals](11-observability-and-evals.md) require an explicit opt-in. Check [the provider gate](../../evals/provider.ts) before enabling it. The original OpenRouter and Codex experiments are recorded in [S19 and S20](15-open-questions.md).
