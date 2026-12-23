import { afterAll, describe, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { addLocalBoardFile, closeApp, newBlankConfig, openApp, previewLocalBoardFile, startBuild } from "../../src/app/index.ts";
import { flashPlanFor } from "../../src/app/firmware-flash-plan.ts";
import type { Board } from "../../src/boards/load.ts";
import type { Candidate } from "../../src/boards/derive/detect.ts";
import { boardByUsbId, boardForCandidate } from "../../src/boards/derive/known.ts";
import { setUserBoards } from "../../src/boards/registry.ts";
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

afterAll(() => setUserBoards([]));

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

  test("a named QMK layout is used through its alias, and a name the file doesn't have lists what it has", () => {
    const row = (n: number) => Array.from({ length: n }, (_, x) => ({ x, y: 0, matrix: [0, x] }));
    const json = JSON.stringify({ keyboard_name: "Two", layout_aliases: { LAYOUT_old: "LAYOUT_small" }, layouts: { LAYOUT_big: { layout: row(6) }, LAYOUT_small: { layout: row(4) } } });
    expect(parseLocalBoardFile("info.json", json, { layout: "LAYOUT_old" })).toMatchObject({ layoutName: "LAYOUT_small" });
    expect(parseLocalBoardFile("info.json", json, { layout: "LAYOUT_small" }).keys).toHaveLength(4);
    expect(() => parseLocalBoardFile("info.json", json, { layout: "LAYOUT_nope" })).toThrow('This file has no layout "LAYOUT_nope". It has LAYOUT_big (6 keys), LAYOUT_small (4 keys).');
  });

  test("a ZMK file with several physical layouts gives one of them, never all their keys together", () => {
    const node = (label: string, name: string, n: number) => `${label}: ${label}_node { compatible = "zmk,physical-layout"; display-name = "${name}"; keys = ${Array.from({ length: n }, (_, x) => `<&key_physical_attrs 100 100 ${x * 100} 0 0 0 0>`).join(", ")}; };`;
    const text = `/ { ${node("five", "Five columns", 5)} ${node("six", "Six columns", 6)} };`;
    const largest = parseLocalBoardFile("corne-ish.dtsi", text);
    expect(largest.keys).toHaveLength(6);
    expect(largest.layouts).toEqual([{ name: "six", keys: 6 }, { name: "five", keys: 5 }]);
    expect(largest.name).toBe("corne ish");
    expect(parseLocalBoardFile("x.dtsi", text, { layout: "five" }).keys).toHaveLength(5);
    expect(parseLocalBoardFile("x.dtsi", text, { layout: "Five columns" }).keys).toHaveLength(5);
    expect(() => parseLocalBoardFile("x.dtsi", text, { layout: "seven" })).toThrow('no layout "seven"');
  });

  test("a board from a file is drawn and edited, but keyloom never builds it or takes it for a keyboard on USB", async () => {
    const app = openApp({ dataDir: tempDir() });
    try {
      const added = await addLocalBoardFile(app, { filename: "info.json", content: QMK_SPLIT_JSON, homeRow: 2 });
      const config = await newBlankConfig(app, { board: added.boardId, name: "mine" });
      await expect(startBuild(app, config.config.id)).rejects.toThrow("doesn't name its firmware target, so keyloom can't build its firmware");
      const derived = deriveBoardFromLocalFile({ filename: "info.json", content: QMK_SPLIT_JSON }).definition;
      const candidate = { firmware: "qmk", name: derived.name, entry: { kind: "qmk", qmk: { target: "custom/ergo_split" } } } as unknown as Candidate;
      expect(boardForCandidate([derived], candidate)).toBeUndefined();
      expect(boardByUsbId([derived], { vendorId: "0x1234", productId: "0x5678" })).toBeUndefined();
    } finally {
      closeApp(app);
    }
  });

  test("neither firmware's imported board claims keyloom can flash it", () => {
    for (const [filename, content] of [["info.json", QMK_SPLIT_JSON], ["pocket.dtsi", ZMK_DTSI]] as const) {
      const { definition, geometry } = deriveBoardFromLocalFile({ filename, content });
      expect(flashPlanFor({ definition, geometry } as Board, "default")).toMatchObject({ manual: expect.stringContaining("your own repository"), tool: null });
    }
  });

  test("a pad with fewer than three rows derives its rows as finger rows with no thumbs and can be added", async () => {
    const pad6 = Array.from({ length: 6 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3), matrix: [0, i] }));
    const pad6Json = JSON.stringify({ keyboard_name: "Pad 6", layouts: { LAYOUT: { layout: pad6 } } });
    const preview6 = previewLocalBoardFile({ filename: "pad6.json", content: pad6Json });
    expect(preview6.keyCount).toBe(6);
    expect(preview6.rows).toHaveLength(2);
    expect(deriveBoardFromLocalFile({ filename: "pad6.json", content: pad6Json }).summary.thumbs).toEqual([]);

    const pad12 = Array.from({ length: 12 }, (_, i) => ({ x: i % 6, y: Math.floor(i / 6), matrix: [0, i] }));
    const pad12Json = JSON.stringify({ keyboard_name: "Pad 12", layouts: { LAYOUT: { layout: pad12 } } });
    const preview12 = previewLocalBoardFile({ filename: "pad12.json", content: pad12Json });
    expect(preview12.keyCount).toBe(12);
    expect(preview12.rows).toHaveLength(2);
    expect(deriveBoardFromLocalFile({ filename: "pad12.json", content: pad12Json }).summary.thumbs).toEqual([]);

    const dir = tempDir();
    const infoPath = join(dir, "pad6.json");
    writeFileSync(infoPath, pad6Json);
    let out = "";
    const io: Io = { out: (t) => void (out += t), err: () => {}, isTTY: false };
    const code = await runCli(["keyboard", "add-file", infoPath, "--format", "json", "--data-dir", dir], io);
    expect(code).toBe(0);
    expect(JSON.parse(out)).toMatchObject({ added: true, board_id: "local/pad-6", key_count: 6 });
  });

  test("replacing a board that has configs is refused when the new file has other keys", async () => {
    const app = openApp({ dataDir: tempDir() });
    try {
      const first = await addLocalBoardFile(app, { filename: "info.json", content: QMK_SPLIT_JSON, homeRow: 2 });
      await expect(addLocalBoardFile(app, { filename: "info.json", content: QMK_SPLIT_JSON, homeRow: 2 })).rejects.toMatchObject({ code: "board_known" });
      const name = first.name;
      await addLocalBoardFile(app, { filename: "p.dtsi", content: ZMK_DTSI, homeRow: 2, name, force: true });
      await newBlankConfig(app, { board: first.boardId, name: "mine" });
      await expect(addLocalBoardFile(app, { filename: "info.json", content: QMK_SPLIT_JSON, homeRow: 2, name, force: true })).rejects.toThrow("has 1 saved config for its 12 ZMK keys");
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
