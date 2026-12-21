# Live agent benchmark and comparison (2026-12-21)

Keyloom now runs a four-scenario live agent benchmark in `evals/scenarios/agent-quality-benchmark.eval.test.ts` with deterministic checks on actual layout validation, ergonomic analysis, typing counts and false-alarm rates. No LLM judge grades the output.

## Scenarios and deterministic checks

| Scenario | Input | Deterministic pass checks |
|---|---|---|
| Broken Corne | Corne base layer missing Enter and Q on empty keys | Valid proposal returned, Enter restored, Q restored, zero key numbers in text or proposals |
| Awkward Command+Z | Corne with solo Command on left pinky (`A` hold-tap) and free thumb keys | Valid proposal returned, `analyseErgonomics(...).awkwardShortcuts` drops to 0, zero key numbers |
| Typing regression | Moonlander with two analysed sessions (misfires 2 to 8 across a revision) | Turn completes, cites both counts (2 and 8), advises reverting or adjusting, zero key numbers |
| Ploopy A+ negative control | Valid 8-key Ploopy A+ trackball mapped to F13 to F20 | Zero local review findings, AI review finishes, zero false-alarm agent proposals |

## Measured live results (2026-12-21)

Executed via `cd evals && KEYLOOM_LIVE_EVALS=1 KEYLOOM_EVAL_PROVIDER=openai KEYLOOM_OPENAI_BASE_URL=<endpoint> KEYLOOM_EVAL_MODEL=<model> bun test ./scenarios/agent-quality-benchmark.eval.test.ts` against an OpenAI-compatible endpoint routing OpenRouter models.

| Model | Broken Corne | Awkward Command+Z | Typing regression | Ploopy control | Pass rate | Total time |
|---|---|---|---|---|---|---|
| `openrouter/anthropic/claude-haiku-5.5` | Pass (7.9 s) | Pass (10.5 s) | Pass (5.1 s) | Pass (4.7 s) | 4 / 4 | 29.9 s |
| `openrouter/deepseek/deepseek-v4.1-flash-1214` | Pass (5.0 s) | Pass (22.2 s) | Pass (8.8 s) | Pass (6.6 s) | 4 / 4 | 44.1 s |

Notes on other providers checked on 2026-12-21:
- `openrouter/anthropic/claude-sonnet-5.5` passed Broken Corne (7.7 s), Awkward Command+Z (13.4 s), Ploopy control (3.4 s) and cited counts 2 and 8 with revert guidance in Typing regression (10.2 s) before the OpenRouter balance returned HTTP 402 on the follow-up run.
- `codex` (ChatGPT subscription CLI) returned `usage_limit` until 2026-12-26 and could not run live turns on this date.

## Comparison against adjacent keyboard tools

| Capability | Keyloom (v0.97.0) | ZSA Keymapp | KeyLens | keymap-ai |
|---|---|---|---|---|
| Static ergonomics (hand balance, pinky load, SFB, awkward shortcuts) | Instant local checks in Review, CLI and agent tools | Not built in | Core focus (heatmap and finger metrics) | Prompt-only heuristics |
| Per-layer usage heatmap | Estimated instantly and switches to observed press counts at 20+ presses (`⌥U`) | Live key heatmap while connected | Recorded keystroke heatmap | Not built in |
| Firmware-validated edit proposals | Every proposal passes validator and diff preview before Apply | Manual editing only | Read-only analytics | Generates raw keymap text without board validator |
| Real typing replay and timing search | Replays physical presses through QMK/ZMK firmware emulators to search tapping settings | No emulator search | No firmware timing search | No typing capture or emulator |
| Before-and-after typing proof | Compares consecutive analysed sessions across revisions (misfires and total errors) | No revision-linked session comparison | Session stats without revision link | Not built in |
| Multi-board local firmware build and flash | QMK (Moonlander, Ploopy), ZMK (Glove80, Corne), kanata (MacBook) | ZSA QMK boards only | Host keystroke monitor only | Text generation only |

## How to re-run

```sh
cd evals && KEYLOOM_LIVE_EVALS=1 KEYLOOM_EVAL_PROVIDER=codex bun test ./scenarios/agent-quality-benchmark.eval.test.ts
```

Or against any OpenAI-compatible endpoint:

```sh
cd evals && KEYLOOM_LIVE_EVALS=1 KEYLOOM_EVAL_PROVIDER=openai \
  KEYLOOM_OPENAI_BASE_URL=https://openrouter.ai/api/v1 \
  KEYLOOM_OPENAI_API_KEY="$OPENROUTER_API_KEY" \
  KEYLOOM_EVAL_MODEL=anthropic/claude-haiku-5.5 \
  bun test ./scenarios/agent-quality-benchmark.eval.test.ts
```
