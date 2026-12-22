---
title: "keyloom workload"
description: "deterministic local workload checks through real firmware; no AI, hardware, apply or sync"
editUrl: false
sidebar:
  label: "workload"
---

Deterministic local workload checks through real firmware; no AI, hardware, apply or sync.

```sh
keyloom workload [options] <command>
```

## keyloom workload list

List tiny original US-ANSI suites (not representative activity frequencies).

```sh
keyloom workload list [options]
```

## keyloom workload evaluate

Evaluate a stored snapshot, one whole-task firmware replay per planned task.

```sh
keyloom workload evaluate [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--suite <file>` | version-1 suite JSON; each text or exact HID task may include a physical witness |
| `--builtin <id>` | built-in suite from workload list (default: prose) |
| `--rev <revision>` | stored revision instead of the current head |
| `--board-rev <revision>` | board revision (default: first declared; no device detection) |

```text
Examples:
  keyloom workload list
  keyloom workload evaluate my-layout --builtin typescript
  keyloom workload compare my-layout --suite tasks.json --ops patch.json

Suite: {"schemaVersion":1,"id":"tiny","host":"us-ansi","tasks":[{"id":"letters","kind":"text","text":"see"},{"id":"copy","kind":"hid","strokes":[{"key":"C","mods":["LCTL"]}]}]}
Witness events: {"at":0,"position":0,"action":"press"}; positions are zero-based. Every key must be released.
Supported search: direct/short hold-tap key sides, explicit modifiers, one momentary layer with transparent fallback. Other semantics need witnesses.
```

## keyloom workload compare

Compare a validated ops patch in memory; pins are hard constraints.

```sh
keyloom workload compare [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--suite <file>` | version-1 suite JSON; each text or exact HID task may include a physical witness |
| `--builtin <id>` | built-in suite from workload list (default: prose) |
| `--rev <revision>` | stored revision instead of the current head |
| `--board-rev <revision>` | board revision (default: first declared; no device detection) |
| `--ops <file>` | ChangeOp JSON array or &#123;ops:[...]}, - for stdin; never saved Required. |

```text
Examples:
  keyloom workload list
  keyloom workload evaluate my-layout --builtin typescript
  keyloom workload compare my-layout --suite tasks.json --ops patch.json

Suite: {"schemaVersion":1,"id":"tiny","host":"us-ansi","tasks":[{"id":"letters","kind":"text","text":"see"},{"id":"copy","kind":"hid","strokes":[{"key":"C","mods":["LCTL"]}]}]}
Witness events: {"at":0,"position":0,"action":"press"}; positions are zero-based. Every key must be released.
Supported search: direct/short hold-tap key sides, explicit modifiers, one momentary layer with transparent fallback. Other semantics need witnesses.
```
