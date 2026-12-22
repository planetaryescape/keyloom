---
title: Ask for a change in plain words
description: Describe what bothers you, look at the proposal on the board, and decide.
sidebar:
  label: Ask for a change
---

Press `⌘K` and say what you want. keyloom answers with a proposal drawn on your keys. Nothing changes until you choose **Apply**.

:::note[Ask runs on a model you connect]
Ask sends your request to a language model from the provider you choose: Anthropic, OpenRouter, Codex, or your own server. You need to [connect one](/docs/guides/connect-a-model/) first, and your provider may charge you. Everything else in keyloom works without it.
:::

## Ask

Name the thing that bothers you. You don't have to know the solution.

- "Holding S gives me Option when I'm just typing fast."
- "Put arrows on H J K L while I hold Space."
- "I need brackets without leaving the home row. I write TypeScript."
- "Copy the key lights from my Moonlander."
- "What does the key next to Enter do?"

keyloom reads the config on screen before it answers. It can also read your other configs, so you can say "like on my Glove80".

## Read the proposal

![A proposal to put arrows on H, J, K and L while Space is held, with the changed keys marked in amber](../../../../assets/screens/proposal.webp)

Keys that would change are amber. The card says what changes and why. Open **Details** for each key. When there is more than one good answer, you get options to compare.

Then choose:

- **Apply** to save it.
- **Not this** to set it aside. It stays in History.
- Or reply. "Use the right thumb instead" gives you a new proposal.

Every proposal passes the same checks as an edit you make by hand. keyloom refuses one that would leave a layer with no way in. A proposal that takes away the only key for something has to say so and give a reason, so you can see what you would lose.

## Tell it what to remember

Give a reason and keyloom keeps it with the change: "Keep Escape on the thumb, I use Vim." Later requests take it into account. Read what it has stored:

```sh
keyloom decisions list "My Moonlander"
```

You can [correct or retire anything it remembers](/docs/guides/decisions/).

## Find a key without asking a model

The same box finds keys and commands on your computer. Type `escape` to see where Escape is, `typing lab` to open the lab, or `heatmap` to see which keys a layer uses most.

## Ask from the terminal

This sends a message to your provider and can cost money:

```sh
keyloom chat "My Moonlander" "Move Backspace to a thumb key."
```

It prints the reply and the ID of any proposal. Look at the proposal, then apply it:

```sh
keyloom change show <change-set-id>
keyloom change apply <change-set-id>
```

## What leaves your computer

Your messages, the layouts and board descriptions it reads, and the decisions you recorded go to the provider you picked. If it reaches a limit, a new conversation can move to another provider you set up, unless you [keep every message on one](/docs/guides/connect-a-model/#keep-every-message-on-one-provider). Typing recordings never go to a model. See [Privacy](/docs/reference/privacy/).
