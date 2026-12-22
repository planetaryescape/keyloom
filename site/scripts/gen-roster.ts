import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { previewKeyboard } from "../../src/app/index.ts";
import { writeSite } from "./generated.ts";

const ROSTER = [
  ["qmk:planck/rev7", "Planck"], ["zmk:kyria_rev3", "Kyria"], ["qmk:lily58/rev1", "Lily58"], ["qmk:dz60", "DZ60"], ["qmk:ferris/sweep", "Ferris Sweep"],
  ["qmk:ergodox_ez/base", "ErgoDox EZ"], ["zmk:reviung41", "REVIUNG41"], ["qmk:keebio/iris/rev8", "Iris"], ["qmk:gmmk/numpad", "GMMK Numpad"], ["qmk:redox/rev1/base", "Redox"],
] as const;

const cacheDir = mkdtempSync(join(tmpdir(), "keyloom-roster-"));
try {
  const boards = await Promise.all(ROSTER.map(async ([candidate, name]) => {
    const { board, boardProblem } = await previewKeyboard({ candidate }, { cacheDir });
    if (board === null) throw new Error(`${candidate}: ${boardProblem}`);
    return { candidate, name, keys: board.keys, hands: board.hands };
  }));
  writeSite("src/roster.json", `${JSON.stringify(boards)}\n`);
  for (const { name, keys } of boards) console.log(name, keys.length);
} finally {
  rmSync(cacheDir, { recursive: true, force: true });
}
