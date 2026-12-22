---
title: "keyloom review"
description: "what keyloom found in a config: problems, suggestions and hints. --run looks again now, with the agent"
editUrl: false
sidebar:
  label: "review"
---

What keyloom found in a config: problems, suggestions and hints. --run looks again now, with the agent.

```sh
keyloom review [options] <command>
```

## keyloom review show

Show the review for a config.

```sh
keyloom review show [options] [layout]
```

| Argument | Description |
|---|---|
| `layout` | config ID or name (optional when there is only one) |

| Option | Description |
|---|---|
| `--run` | make the review of the head now and wait for the agent's part |
| `--force` | with --run, run the agent again even when it already looked at this version |
| `--activities <ids>` | with --run, remember comma-separated workloads: prose,typescript,python,json,shell,shortcuts; none disables tests (needs Docker) |
| `--json` | print JSON, whatever the output format |
| `--provider <provider>` | model provider for the agent's look: anthropic, openrouter, codex, openai (default: the config, then the first one with a credential) |

## keyloom review rolls

Preview a local fix for accidental home-row modifiers.

```sh
keyloom review rolls [options] [layout]
```

| Argument | Description |
|---|---|
| `layout` | config ID or name |

| Option | Description |
|---|---|
| `--finding <id>` | select one of the listed hints |
| `--base <revision>` | the saved revision from the preview |
| `--apply` | save the preview as one change (requires --finding and --base) |
| `--json` | print JSON, whatever the output format |

## keyloom review fix

Ask for a repair to a review finding, or fix all visible findings.

```sh
keyloom review fix [options] [layout]
```

| Argument | Description |
|---|---|
| `layout` | config ID or name (optional when there is only one) |

| Option | Description |
|---|---|
| `--json` | print JSON, whatever the output format |
| `--provider <provider>` | model provider for the run: anthropic, openrouter, codex, openai (default: the config, then the first one with a credential) |
| `--finding <id>` | request a repair for this visible problem or hint |
| `--draft` | print the scoped request without starting an agent run (requires --finding) |

## keyloom review dismiss

Hide a review finding on a config.

```sh
keyloom review dismiss [options] <id>
```

| Argument | Description |
|---|---|
| `id` | item ID to dismiss |

| Option | Description |
|---|---|
| `--layout <layout>` | config ID or name (optional when there is only one) |

## keyloom review restore

Restore a hidden review finding on a config.

```sh
keyloom review restore [options] <id>
```

| Argument | Description |
|---|---|
| `id` | item ID to restore |

| Option | Description |
|---|---|
| `--layout <layout>` | config ID or name (optional when there is only one) |
