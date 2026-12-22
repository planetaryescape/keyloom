---
title: "keyloom version"
description: "a config's versions: what went on the keyboard and when, naming them, going back and comparing"
editUrl: false
sidebar:
  label: "version"
---

A config's versions: what went on the keyboard and when, naming them, going back and comparing.

```sh
keyloom version [options] <command>
```

## keyloom version list

Versions newest first, each with the revisions made since the one before it; revisions newer than the newest version are listed first as not yet on a keyboard.

```sh
keyloom version list [options] <config>
```

| Argument | Description |
|---|---|
| `config` | config ID or name |

| Option | Description |
|---|---|
| `--json` | print JSON, whatever the output format |

## keyloom version name

Name a revision (or a version) as a version, with or without it ever going on the keyboard; an empty name clears it.

```sh
keyloom version name [options] <config> <target> <name>
```

| Argument | Description |
|---|---|
| `config` | config ID or name |
| `target` | a revision ID, a version ID or a version's name |
| `name` | the name, such as "before the HRM tweak" |

| Option | Description |
|---|---|
| `--json` | print JSON, whatever the output format |

## keyloom version restore

Go back to a version as a new revision (the page's Go back), refusing one that breaks a rule the head doesn't; the keyboard changes only when it syncs.

```sh
keyloom version restore [options] <config> <target>
```

| Argument | Description |
|---|---|
| `config` | config ID or name |
| `target` | a version ID, a version's name or a revision ID |

| Option | Description |
|---|---|
| `--json` | print JSON, whatever the output format |

## keyloom version compare

What differs between a version (or any revision) and the head, key by key.

```sh
keyloom version compare [options] <config> <target>
```

| Argument | Description |
|---|---|
| `config` | config ID or name |
| `target` | a version ID, a version's name or a revision ID |
