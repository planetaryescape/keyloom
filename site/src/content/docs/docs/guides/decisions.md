---
title: Correct what keyloom remembers
description: Read the reasons keyloom keeps with your changes, fix them, and say what worked.
sidebar:
  label: What keyloom remembers
---

keyloom keeps the reason behind a change. It comes from [Ask](/docs/guides/ask/), from **Why this change?** when you tune a hold, or from `--reason` in the CLI. Ask reads these reasons before it proposes something new. The editor reminds you of one when you are about to change the same key.

## Read what it has stored

In the app, press `⌘K`, open the **…** menu in the chat and choose **Decisions**. Point at one to light up its keys. From the terminal:

```sh
keyloom decisions list "My Moonlander"
```

A new library prints `no decisions`. The list leaves out decisions you retired. Add `--status retired` to see those.

## Correct a decision

Choose **Edit** on the decision, or name what to change:

```sh
keyloom decisions edit <decision> --reason "I moved to a Mac, so Command matters more than Control"
```

`--goal`, `--choice` and `--reason` replace that part of the text. `keyloom decisions show <decision>` prints the result.

## Say whether a change worked

A week after you flash a change, the chat asks **Has this worked out?** Choose **It helped** or **It didn't help**, then write what you noticed. Ask quotes that note before it suggests undoing something that helped you. **Not now** stops the question.

You can answer from the terminal too. `due` lists the changes that are waiting for an answer:

```sh
keyloom decisions due "My Moonlander"
keyloom decisions outcome <decision> --status tried_helpful --note "No accidental Option in a week"
```

Use `tried_unhelpful` if it didn't help. `keyloom decisions dismiss <decision>` stops the question without an answer.

## Make it forget

Choose **Retire**, then **Retire** again to confirm:

```sh
keyloom decisions retire <decision>
```

Ask no longer sees a retired decision, and the editor stops reminding you about it. The record stays in your database. Retiring a decision doesn't change any key.

## See also

- [All `decisions` options](/docs/reference/cli/decisions/)
- [What goes to a model](/docs/reference/privacy/)
