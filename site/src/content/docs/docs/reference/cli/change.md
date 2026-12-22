---
title: "keyloom change"
description: "check, propose and apply changes to a layout"
editUrl: false
sidebar:
  label: "change"
---

Check, propose and apply changes to a layout.

```sh
keyloom change [options] <command>
```

## keyloom change check

Validate ops against the head without saving anything; exits 4 if they are invalid.

```sh
keyloom change check [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--ops <file>` | JSON ops, or - for stdin Required. |
| `--base <revision>` | the revision the ops were written against (default: the head) |

## keyloom change propose

Save a valid change set against the head; prints its ID.

```sh
keyloom change propose [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--ops <file>` | JSON ops, or - for stdin Required. |
| `--explain <text>` | why, in one line; it becomes the revision summary Required. |
| `--reason <text>` | why you want this, to remember: applying it writes a decision that later changes to these keys bring up |

## keyloom change list

Change sets for a layout, newest first.

```sh
keyloom change list [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--status <status>` | only change sets in this state One of `proposed`, `applied`, `rejected`, `superseded`. |

## keyloom change show

Ops, explanation and validation of a change set.

```sh
keyloom change show [options] <change-set>
```

| Argument | Description |
|---|---|
| `change-set` | change set ID |

## keyloom change apply

Apply a proposed change set to the head; prints the new revision ID. Exits 5 if the head moved under it, 4 if it no longer validates.

```sh
keyloom change apply [options] <change-set>
```

| Argument | Description |
|---|---|
| `change-set` | change set ID |

## keyloom change reject

Reject a proposed change set.

```sh
keyloom change reject [options] <change-set>
```

| Argument | Description |
|---|---|
| `change-set` | change set ID |
