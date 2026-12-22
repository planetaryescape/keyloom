---
title: "keyloom build"
description: "generate and build; prints the build ID and artifact path"
editUrl: false
sidebar:
  label: "build"
---

Generate and build; prints the build ID and artifact path.

```sh
keyloom build [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--rev <revision>` | a revision ID instead of the head |
| `--board-rev <revision>` | board revision, such as reva or revb (detected from a connected keyboard when omitted) |
