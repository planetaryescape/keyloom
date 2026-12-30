import { describe, expect, test } from "bun:test";
import type { BoardChoice } from "../../src/api/http.ts";
import { acceptsFile, firstFreeName, guideFor, importCommand, importIntro, importLine, offersStartBlank } from "../../src/web/import/export-steps.ts";

const board = (id: string, importers: string[]): BoardChoice => ({ id, name: id, vendor: "v", firmware: "zmk", keyCount: 42, importers });

describe("the import cards", () => {
  test("each importer accepts its native format and portable keyloom exports", () => {
    for (const id of ["oryx-source", "zmk-keymap", "zmk-layout-editor-keymap", "karabiner-json", "qmk-keymap", "unknown"]) {
      const guide = guideFor(board("x/y", [id]));
      expect(acceptsFile(guide, "keyloom-123456ABCDEF.JSON")).toBe(true);
      expect(guide.extensions.filter((ext) => ext === ".json")).toHaveLength(1);
      expect(acceptsFile(guide, "firmware.uf2")).toBe(false);
    }
    const oryx = guideFor(board("zsa/moonlander", ["oryx-source"]));
    expect(oryx.steps).toContain("Oryx");
    expect(acceptsFile(oryx, "synchronized_source.zip")).toBe(true);
    expect(acceptsFile(oryx, "glove80.keymap")).toBe(false);
    const layoutEditor = guideFor(board("moergo/glove80", ["zmk-layout-editor-keymap"]));
    expect(acceptsFile(layoutEditor, "My Layout.KEYMAP")).toBe(true);
    expect(acceptsFile(layoutEditor, "export.zip")).toBe(false);
  });

  test("a board whose importers have no guide still gets a card that takes either file", () => {
    const guide = guideFor(board("new/board", ["something-new"]));
    expect(acceptsFile(guide, "a.zip")).toBe(true);
    expect(acceptsFile(guide, "a.keymap")).toBe(true);
    expect(acceptsFile(guide, "a.txt")).toBe(false);
  });

  test("the command under a card names the board", () => {
    expect(importCommand(board("moergo/glove80", ["zmk-layout-editor-keymap"]))).toBe("keyloom import --board moergo/glove80 <file>");
    expect(importCommand(board("moergo/glove80", ["zmk-layout-editor-keymap"]), ["prose", "shortcuts"])).toBe("keyloom import --board moergo/glove80 --activities prose,shortcuts <file>");
  });

  // R1-24: the card opens the editor its steps start in, and reads the Mac's hidden Karabiner file with a button.
  test("Oryx and the Layout Editor are linked, and only Karabiner's card reads from this Mac", () => {
    expect(guideFor(board("zsa/moonlander", ["oryx-source"])).link?.href).toBe("https://configure.zsa.io");
    expect(guideFor(board("moergo/glove80", ["zmk-layout-editor-keymap"])).link?.href).toBe("https://my.glove80.com");
    expect(guideFor(board("apple/macbook", ["karabiner-json"])).readFromMac).toBe(true);
    expect(guideFor(board("foostan/corne", ["zmk-keymap"])).readFromMac).toBeUndefined();
  });

  test("off a Mac, Karabiner's card asks for a copy of the file and never says \"this Mac\" (D-684)", () => {
    const guide = guideFor({ ...board("apple/macbook", ["karabiner-json"]), firmware: "kanata", needsMac: true });
    expect(guide.readFromMac).toBeUndefined();
    expect(guide.steps).toContain("karabiner.json from your Mac");
    expect(guide.steps).not.toContain("this Mac");
    expect(importIntro([{ ...board("apple/macbook", ["karabiner-json"]), firmware: "kanata", needsMac: true }])).not.toContain("this Mac");
    expect(importLine({ ...board("apple/macbook", ["karabiner-json"]), firmware: "kanata", needsMac: true })).not.toContain("this Mac");
  });

  test("every importer the boards declare has a guide", async () => {
    const { IMPORTER_IDS } = await import("../../src/boards/schema.ts");
    for (const id of IMPORTER_IDS) expect(guideFor(board("x/y", [id])).tool).not.toBe("your editor");
  });
});

test("Read it from this Mac with no Karabiner settings offers Start blank; a settings file it can't read keeps the drop (R3-12)", () => {
  expect(offersStartBlank("karabiner_missing")).toBe(true);
  for (const code of ["karabiner_denied", "karabiner_too_large", "karabiner_not_a_file", "karabiner_unavailable", undefined]) expect(offersStartBlank(code)).toBe(false);
});

describe("Start blank's name", () => {
  test("is the base name, or the first free numbered one when it is taken", () => {
    expect(firstFreeName("Glove80 daily", [])).toBe("Glove80 daily");
    expect(firstFreeName("Glove80 daily", ["Glove80 daily"])).toBe("Glove80 daily 2");
    expect(firstFreeName("Glove80 daily", ["Glove80 daily", "Glove80 daily 2", "Other"])).toBe("Glove80 daily 3");
  });
});
