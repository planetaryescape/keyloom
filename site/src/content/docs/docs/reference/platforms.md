---
title: What works on each computer
description: macOS, Linux and Windows support for editing, building, flashing and remapping.
sidebar:
  label: Platforms
---

| | Mac, Apple silicon | Mac, Intel | Linux x64 | Windows x64 |
|---|---|---|---|---|
| CLI | Yes | Yes | Yes | Some commands |
| Web app | Yes | Yes | Yes | No |
| Desktop app | Yes | No | No | No |
| Build firmware | With Docker | With Docker | With Docker | No |
| Flash QMK and ZMK boards | Yes | Yes | Yes | No |
| Typing lab | Yes | Yes | Yes | No |
| Remap the built-in keyboard | Yes | Yes | No | No |

Windows runs `doctor`, `import`, `layout`, `boards` and `change`. There is no release for Linux on ARM.

You can edit a MacBook layout on any computer. To use it, run keyloom on that Mac.

Check your own machine:

```sh
keyloom doctor
```
