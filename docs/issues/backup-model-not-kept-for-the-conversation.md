# A conversation answered by a backup model goes back to the provider that ran out

Status: fixed in `3ac84642` on `fix/open-issues`, 2026-12-23 (D-753). `runPreparedMessage` now updates the conversation row with the answering provider, model and endpoint when failover changes them, without altering legacy `model: null` rows when no failover occurs. Covered by `test/app/provider-fallback.test.ts` and `test/agent/neutral-blocks.test.ts`.

Found 2026-12-22 on 0.99.0 while checking the documentation against the code. Read from the source, not reproduced against a live provider.

When a new conversation's first provider reaches a limit, `fallbackAgentModel` in `src/app/chat-model.ts` answers from the next ready one (D-739). `storeMessage` in `src/app/conversations.ts` has already written the conversation's row by then, with the first provider and its model. Nothing updates the row afterwards.

The next message reads that row. `messageModel` passes its provider and model to `defaultAgentModel`, which treats them as fixed, so the backup is not tried. The person sees one answer, then a usage limit on their second message.

Possible fix: save the provider and model that answered on the conversation when the first turn ends. The website's [Connect a model](../../site/src/content/docs/docs/guides/connect-a-model.md) page describes the current behaviour until then.
