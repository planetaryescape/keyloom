---
title: "keyloom emulate"
description: "run the real firmware logic on this machine and print what the keyboard would send for a sequence of key presses"
editUrl: false
sidebar:
  label: "emulate"
---

Run the real firmware logic on this machine and print what the keyboard would send for a sequence of key presses.

```sh
keyloom emulate [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--keys <script>` | the key presses, such as "hold 31 300 then tap 32" |
| `--script <file>` | a file with the key presses, one step per line |
| `--rev <revision>` | a revision ID instead of the head |
| `--board-rev <revision>` | board revision, such as reva or revb (QMK boards with several) |

```text
Key script:
Steps are separated by `then`, `;` or new lines; `#` starts a comment in a script file. Keys are numbered as in the editor.
  tap 31         press key 31 and let go
  tap 31+32      press both together and let go together (a chord or combo)
  hold 31 [ms]   press key 31 and keep it down; the next step starts ms later (default 400)
  release 31     let go of a held key (keys still down at the end are released for you)
  wait 200       let 200 ms pass
  @500 tap 31    start that step at 500 ms instead of right after the previous one
Example: "hold 31 300 then tap 32" holds key 31 for 300 ms, taps key 32 while it is down, then lets go of 31.
```
