---
title: "keyloom doctor"
description: "check the database, device helper, model credential and firmware toolchain"
editUrl: false
sidebar:
  label: "doctor"
---

Check the database, device helper, model credential and firmware toolchain.

```sh
keyloom doctor [options]
```

| Option | Description |
|---|---|
| `--device-helper-only` | check only the installed helper pair, without device discovery or network/toolchain probes |
| `--start-docker` | start Docker Desktop (or whatever runs the daemon here) when it isn't running, then check the toolchain |
| `--install-docker` | install Docker (Colima, with Homebrew on a Mac) and start it, then check the toolchain |
| `--download <tool>` | on a Mac without Homebrew: download kanata's or zapp's pinned release, check its SHA-256 and keep it in keyloom's own folder, then check One of `kanata`, `zapp`. |
| `--restart-docker` | restart what runs Docker: the Mac app, when it refuses this account its socket, or Colima, when it won't start; then check the toolchain |
