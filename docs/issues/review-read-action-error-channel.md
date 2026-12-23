# Review read and action errors share a presentation channel

Status: fixed in `3ac84642` on `fix/open-issues`, 2026-12-23. `useReview` now keeps `readError` and `actionError` on separate state channels so `readFailed`, `loadProblem`, and recovery polling depend only on `readError`, and `ReviewPanel` only renders loading-state errors when `readFailed || running`. Covered by `test/web/review-error-channel.test.tsx` and extended in `test/web/review-loading.fixture.tsx`.

`useReview` stores GET failures and POST action failures in the same `problem` field. `ReviewPanel` uses that field to choose the generic **Review unavailable** state while a replacement is still locked. An action failure overlapping a new event/read could therefore briefly use the read-failure presentation even though it was the POST that failed.

An action error can appear before the replacement GET starts. Starting that GET clears `problem`, and the generation guard ignores a POST rejection that has become superseded; the original action error is not retained through the replacement read. **Try loading again** performs only GET: this presentation ambiguity does not unlock stale findings, approve Apply or start another provider call.

## Next check

Extend `test/web/review-loading.fixture.tsx` to hold a POST rejection across the matching review event and the start of its replacement GET. Establish whether the visible overlap survives a React commit. If it does, separate read and action errors in the hook and make the failed-read state depend only on the read channel.

Keep the existing failed-GET lock, foreign-event isolation, read-only retry and dismissal-draft assertions. Do not broaden retries into model reruns or change review scheduling to fix error wording.
