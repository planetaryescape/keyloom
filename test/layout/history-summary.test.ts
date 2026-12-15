import { describe, expect, test } from "bun:test";
import { plainSummary, revisionStep, tidySummary } from "../../src/layout/history-summary.ts";

describe("history summaries", () => {
  test("only history actions change the direction of the next step", () => {
    for (const summary of ["Undo: Q", "Redo: Q", "Back to: Q"]) {
      for (const origin of ["editor", "agent"]) {
        expect(revisionStep({ origin, summary })).toEqual({ direction: "undo", summary });
      }
    }
    const step = (summary: string) => revisionStep({ origin: "undo", summary });
    expect(step("Undo: Q")).toEqual({ direction: "redo", summary: "Q" });
    expect(step("Redo: Q")).toEqual({ direction: "undo", summary: "Q" });
    expect(step("Back to: Q")).toEqual({ direction: "redo", summary: "Back to: Q" });
    expect(step("Redo: Back to: Q")).toEqual({ direction: "undo", summary: "Back to: Q" });
    expect(step("Undo: Undo: Q")).toEqual({ direction: "redo", summary: "Undo: Q" });
  });

  test("plainSummary drops a whole stack of prefixes and leaves the change", () => {
    expect(plainSummary("Back to: Redo: Back to: Layer 1, key 7: Tap A")).toBe("Layer 1, key 7: Tap A");
    expect(plainSummary("Layer 1, key 7: Tap A")).toBe("Layer 1, key 7: Tap A");
    expect(plainSummary("Undo: Undo: x")).toBe("x");
  });

  test("tidySummary keeps the first prefix only", () => {
    expect(tidySummary("Back to: Redo: Back to: Layer 1, key 7: Tap A")).toBe("Back to: Layer 1, key 7: Tap A");
    expect(tidySummary("Redo: Back to: X")).toBe("Redo: X");
    expect(tidySummary("Undo: X")).toBe("Undo: X");
    expect(tidySummary("Added layer Undo: later")).toBe("Added layer Undo: later");
  });
});
