import { expect, test } from "bun:test";
import { reviewHeadline } from "../../src/web/review/review-words.ts";

// D-670: the board review's headline names its state, and the panel leads with one sentence.
const now = new Date(2026, 11, 2, 15, 0).getTime();
const oneSentence = (text: string) => expect(text.match(/[.!?…](\s|$)/g)?.length ?? 0).toBeLessThanOrEqual(1);

test("a config nobody has looked at never reads as looked over (R1-02)", () => {
  const { title, lead } = reviewHeadline({ kind: "none" }, "Synchronized", now);
  expect(title).toBe("Not looked over yet");
  expect(lead).not.toMatch(/looked (it )?over/i);
  oneSentence(lead);
});

test("a look in progress says so", () => {
  const { title, lead } = reviewHeadline({ kind: "looking" }, "Synchronized", now);
  expect(title).toBe("Looking over…");
  expect(lead).toContain("Synchronized");
  oneSentence(lead);
});

test("a finished look names when it happened", () => {
  expect(reviewHeadline({ kind: "done", trigger: "connect", checkedAt: new Date(2026, 11, 2, 14, 2).getTime() }, "Synchronized", now).title).toMatch(/^Looked over today at (14[:.]02|0?2[:.]02\s?PM)$/);
  expect(reviewHeadline({ kind: "done", trigger: "apply", checkedAt: now - 10_000 }, "Synchronized", now).title).toBe("Looked over just now");
  const { lead } = reviewHeadline({ kind: "done", trigger: "apply", checkedAt: now }, "Synchronized", now);
  expect(lead).toContain("after your change");
  expect(lead).toContain("checked this config's source");
  expect(lead).not.toContain("Synchronized's");
  oneSentence(lead);
});

test("a review that can't be read is unavailable, and one for an older version is out of date", () => {
  expect(reviewHeadline({ kind: "unavailable" }, "Synchronized", now).title).toBe("Review unavailable");
  expect(reviewHeadline({ kind: "stale", reason: "The keyboard reconnected. A fresh analysis is required." }, "Synchronized", now)).toEqual({ title: "Review out of date", lead: "The keyboard reconnected. A fresh analysis is required." });
  oneSentence(reviewHeadline({ kind: "stale", reason: null }, "Synchronized", now).lead);
});
