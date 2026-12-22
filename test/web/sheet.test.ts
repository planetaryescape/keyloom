import { describe, expect, test } from "bun:test";
import { SHEET_SIZES, clampSheet, nearestSize, sheetHeight, shorter, taller } from "../../src/web/shell/sheet.ts";

// The bottom sheet on a phone (18#phones): three heights that a drag, two buttons and the arrow keys all land on.
describe("sheet heights", () => {
  test("peek is under half, half is under full, at any phone height", () => {
    for (const viewport of [568, 667, 844, 932, 1180]) {
      const [peek, half, full] = SHEET_SIZES.map((size) => sheetHeight(size, viewport));
      expect(peek).toBeLessThan(half as number);
      expect(half).toBeLessThan(full as number);
    }
  });

  test("half leaves the board visible: under half the window, and never more than 460px", () => {
    expect(sheetHeight("half", 844)).toBeLessThan(844 / 2);
    expect(sheetHeight("half", 2000)).toBe(460);
  });

  test("full stops at the header, leaving it and the chat bar", () => {
    expect(sheetHeight("full", 844)).toBe(844 - 54 - 44);
  });

  test("the saved key, modifiers and sync action fit under the selected row", () => {
    for (const height of [568, 640, 667, 690, 844, 932]) {
      const card = sheetHeight("half", height, "key");
      expect(card).toBeGreaterThanOrEqual(392);
      expect(height - card - 88).toBeGreaterThanOrEqual(88);
      expect(nearestSize(card, height, "key")).toBe("half");
      expect(card).toBeLessThan(sheetHeight("full", height));
    }
    expect(sheetHeight("half", 844, "key")).toBeLessThan(844 / 2);
    expect(sheetHeight("half", 932, "key")).toBe(sheetHeight("half", 932));
    expect(nearestSize(390, 568, "key")).toBe("half");
    expect(nearestSize(390, 568)).toBe("full");
  });

  test("repeating shows both choices for two letters and still leaves room to pick a destination", () => {
    expect(sheetHeight("half", 844, "repeat")).toBe(428);
    expect(sheetHeight("half", 667, "repeat")).toBe(337);
    expect(sheetHeight("half", 568, "repeat")).toBe(sheetHeight("half", 568));
    expect(nearestSize(337, 667, "repeat")).toBe("half");
  });

  test("asking about a pair on a short phone leaves both the thumb keys and the composer visible", () => {
    expect(sheetHeight("half", 568, "chat")).toBe(292);
    expect(sheetHeight("half", 667, "chat")).toBe(348);
    expect(sheetHeight("half", 844, "chat")).toBe(sheetHeight("half", 844));
    expect(nearestSize(292, 568, "chat")).toBe("half");
  });
});

describe("dragging", () => {
  test("a drag is held between peek and full", () => {
    expect(clampSheet(10, 844)).toBe(sheetHeight("peek", 844));
    expect(clampSheet(5000, 844)).toBe(sheetHeight("full", 844));
    expect(clampSheet(300, 844)).toBe(300);
  });

  test("a drag ends on the nearest size", () => {
    expect(nearestSize(130, 844)).toBe("peek");
    expect(nearestSize(sheetHeight("half", 844) + 20, 844)).toBe("half");
    expect(nearestSize(700, 844)).toBe("full");
  });

  test("the buttons step one size and stop at the ends", () => {
    expect(taller("peek")).toBe("half");
    expect(taller("full")).toBe("full");
    expect(shorter("half")).toBe("peek");
    expect(shorter("peek")).toBe("peek");
  });
});
