---
title: "keyloom decisions"
description: "what keyloom remembers about why keys are where they are, and what matters to you"
editUrl: false
sidebar:
  label: "decisions"
---

What keyloom remembers about why keys are where they are, and what matters to you.

```sh
keyloom decisions [options] <command>
```

## keyloom decisions list

Decisions for a layout, newest first; retired ones are included only with --status retired.

```sh
keyloom decisions list [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--kind <kind>` | only this kind One of `choice`, `priority`. |
| `--status <status>` | only this status One of `hypothesis`, `tried_helpful`, `tried_unhelpful`, `superseded`, `retired`. |

## keyloom decisions show

One decision in full.

```sh
keyloom decisions show [options] <decision>
```

| Argument | Description |
|---|---|
| `decision` | decision ID |

## keyloom decisions edit

Correct what a decision says.

```sh
keyloom decisions edit [options] <decision>
```

| Argument | Description |
|---|---|
| `decision` | decision ID |

| Option | Description |
|---|---|
| `--goal <text>` | what you said or wanted |
| `--choice <text>` | what was chosen |
| `--reason <text>` | why |
| `--status <status>` | set the status One of `hypothesis`, `tried_helpful`, `tried_unhelpful`, `superseded`, `retired`. |

## keyloom decisions retire

Stop using a decision: the agent no longer sees it and the validator no longer checks it; the record stays.

```sh
keyloom decisions retire [options] <decision>
```

| Argument | Description |
|---|---|
| `decision` | decision ID |

## keyloom decisions outcome

Record how a choice turned out, in your words; the agent quotes it before proposing to undo something that helped.

```sh
keyloom decisions outcome [options] <decision>
```

| Argument | Description |
|---|---|
| `decision` | decision ID |

| Option | Description |
|---|---|
| `--status <status>` | how it went One of `tried_helpful`, `tried_unhelpful`. Required. |
| `--note <text>` | what you noticed Required. |

## keyloom decisions due

Choices you have had on your keyboard for a week and not been asked about.

```sh
keyloom decisions due [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--now <time>` | pretend it is this ISO time, to see what would be due then |

## keyloom decisions dismiss

Stop asking whether a choice worked out; it stays a hypothesis.

```sh
keyloom decisions dismiss [options] <decision>
```

| Argument | Description |
|---|---|
| `decision` | decision ID |
