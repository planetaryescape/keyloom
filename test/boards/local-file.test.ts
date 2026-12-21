import { describe, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { addLocalBoardFile, closeApp, openApp, previewLocalBoardFile } from "../../src/app/index.ts";
import { deriveBoardFromLocalFile, parseLocalBoardFile } from "../../src/boards/derive/local-file.ts";
import { runCli } from "../../src/cli/main.ts";
import type { Io } from "../../src/cli/output.ts";
import { caseParts } from "../../src/web/keyboard/case-shape.ts";
import { tempDir } from "../helpers/tmp.ts";

const QMK_SPLIT_JSON = JSON.stringify({
  keyboard_name: "Custom Ergo Split",
  manufacturer: "MakerLab",
  usb: { vid: "0x1234", pid: "0x5678" },
  layouts: {
    LAYOUT_split_3x5_2: {
      layout: [
        { x: 0, y: 0.4 }, { x: 1, y: 0.2 }, { x: 2, y: 0 }, { x: 3, y: 0.2 }, { x: 4, y: 0.3 },
        { x: 0, y: 1.4 }, { x: 1, y: 1.2 }, { x: 2, y: 1 }, { x: 3, y: 1.2 }, { x: 4, y: 1.3 },
        { x: 0, y: 2.4 }, { x: 1, y: 2.2 }, { x: 2, y: 2 }, { x: 3, y: 2.2 }, { x: 4, y: 2.3 },
        { x: 3.4, y: 3.5, r: 15, rx: 3.4, ry: 3.5 }, { x: 4.5, y: 3.7, r: 30, rx: 3.4, ry: 3.5 },
        { x: 8, y: 0.3 }, { x: 9, y: 0.2 }, { x: 10, y: 0 }, { x: 11, y: 0.2 }, { x: 12, y: 0.4 },
        { x: 8, y: 1.3 }, { x: 9, y: 1.2 }, { x: 10, y: 1 }, { x: 11, y: 1.2 }, { x: 12, y: 1.4 },
        { x: 8, y: 2.3 }, { x: 9, y: 2.2 }, { x: 10, y: 2 }, { x: 11, y: 2.2 }, { x: 12, y: 2.4 },
        { x: 8.5, y: 3.7, r: -30, rx: 9.6, ry: 3.5 }, { x: 9.6, y: 3.5, r: -15, rx: 9.6, ry: 3.5 },
      ],
    },
  },
});

const ZMK_DTSI = `
/ {
  custom_layout: custom_layout {
    compatible = "zmk,physical-layout";
    display-name = "Pocket 12";
    keys =
      <&key_physical_attrs 100 100 0 0 0 0 0>,
      <&key_physical_attrs 100 100 100 0 0 0 0>,
      <&key_physical_attrs 100 100 200 0 0 0 0>,
      <&key_physical_attrs 100 100 300 0 0 0 0>,
      <&key_physical_attrs 100 100 0 100 0 0 0>,
      <&key_physical_attrs 100 100 100 100 0 0 0>,
      <&key_physical_attrs 100 100 200 100 0 0 0>,
      <&key_physical_attrs 100 100 300 100 0 0 0>,
      <&key_physical_attrs 100 100 0 200 0 0 0>,
      <&key_physical_attrs 100 100 100 200 0 0 0>,
      <&key_physical_attrs 100 100 200 200 0 0 0>,
      <&key_physical_attrs 100 100 300 200 0 0 0>;
  };
};
`;

describe("local QMK and ZMK board file derivation", () => {
  test("parses QMK info.json, infers hugged display for angled split geometry, and generates split sculpted plates", () => {
    const parsed = parseLocalBoardFile("info.json", QMK_SPLIT_JSON);
    expect(parsed.firmware).toBe("qmk");
    expect(parsed.name).toBe("Custom Ergo Split");
    expect(parsed.keys).toHaveLength(34);

    const derived = deriveBoardFromLocalFile({ filename: "info.json", content: QMK_SPLIT_JSON });
    expect(derived.definition.id).toBe("local/custom-ergo-split");
    expect(derived.definition.display).toEqual({ caseHug: 0.24 });

    const parts = caseParts(derived.geometry.keys, derived.definition.hands, derived.definition.display);
    expect(parts.map((p) => `${p.kind}:${p.hand}`)).toEqual(["plate:left", "plate:right"]);
    expect(parts[0]?.d.indexOf("M", 1)).toBeGreaterThan(0);
  });

  test("parses ZMK physical layout devicetree and stores a valid local board", async () => {
    const preview = previewLocalBoardFile({ filename: "pocket.dtsi", content: ZMK_DTSI });
    expect(preview.firmware).toBe("zmk");
    expect(preview.name).toBe("Pocket 12");
    expect(preview.keyCount).toBe(12);

    const dir = tempDir();
    const app = openApp({ dataDir: dir });
    try {
      const added = await addLocalBoardFile(app, { filename: "pocket.dtsi", content: ZMK_DTSI, homeRow: preview.guessedHomeRow });
      expect(added.boardId).toBe("local/pocket-12");
      expect(added.name).toBe("Pocket 12");
    } finally {
      closeApp(app);
    }
  });

  test("CLI `keyboard add-file` adds a board from a local info.json file", async () => {
    const dir = tempDir();
    const infoPath = join(dir, "custom-split.json");
    writeFileSync(infoPath, QMK_SPLIT_JSON);
    let out = "";
    const io: Io = { out: (t) => void (out += t), err: () => {}, isTTY: false };
    const code = await runCli(["keyboard", "add-file", infoPath, "--format", "json", "--data-dir", dir], io);
    expect(code).toBe(0);
    const body = JSON.parse(out);
    expect(body).toMatchObject({ added: true, board_id: "local/custom-ergo-split", firmware: "qmk", key_count: 34 });
  });
});
