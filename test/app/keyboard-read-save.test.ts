import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { type App, type Layout, closeApp, getLayout, listLayouts, openApp, renameConfig, saveKeyboardRead, syncStatus } from "../../src/app/index.ts";
import { type KeyboardReading } from "../../src/app/sync-keyboard.ts";
import { createLayout } from "../../src/persistence/layouts.ts";
import { MIGRATIONS } from "../../src/persistence/migrations.ts";
import { databasePath } from "../../src/persistence/paths.ts";
import { reviewActivities } from "../../src/persistence/review-workloads.ts";
import { appendRevision } from "../../src/persistence/revisions.ts";
import { claimSync, finishSync, newSyncId } from "../../src/persistence/syncs.ts";
import { transact } from "../../src/persistence/transaction.ts";
import { tempDir } from "../helpers/tmp.ts";
import { key, tinyLayout } from "../helpers/workload.ts";

const boardId = "keebart/corne-choc-pro-bt";
const code = "123456ABCDEF";
const other = "000000000000";
const layout = (letter = "A"): Layout => ({ ...tinyLayout(Array(46).fill(key(letter))), firmware: "zmk", boardId });
const connected = (keys = [code], missingHalves = ["right half"]): KeyboardReading => ({ state: "keyloom", boardRevision: "default", keys, missingHalves });

async function status(app: App, reading = connected()) {
  const [view] = await syncStatus(app, { deps: {
    readKeyboards: async () => new Map([[boardId, reading]]),
    build: async () => { throw new Error("Unexpected build"); },
    flash: async () => { throw new Error("Unexpected write"); },
  } });
  return view!;
}

test("a repeat read reopens a renamed copy after restart and never counts as a verified flash", async () => {
  const dataDir = tempDir();
  const first = openApp({ dataDir });
  const saved = saveKeyboardRead(first, code, layout(), ["shell"]);
  renameConfig(first, saved.layoutId, "Travel");
  closeApp(first);
  const app = openApp({ dataDir });
  expect(saveKeyboardRead(app, code, layout())).toEqual({ ...saved, name: "Travel" });
  expect(reviewActivities(app.db, saved.layoutId)).toEqual(["shell"]);
  expect(listLayouts(app)).toHaveLength(1);
  for (const reading of [connected(), connected([code], [])]) {
    expect(await status(app, reading)).toMatchObject({ state: { kind: "recovered", source: "keyboard" }, last: null, auto: { on: false, proven: false } });
  }
  expect((await status(app, { state: "absent" })).state.kind).toBe("not_connected");
  for (const reading of [connected([other]), connected([code, other], []), connected([code], ["left half"])]) {
    expect((await status(app, reading)).state.kind).not.toBe("recovered");
  }
  expect(app.db.query("SELECT (SELECT count(*) FROM builds) AS builds, (SELECT count(*) FROM flashes) AS flashes").get()).toEqual({ builds: 0, flashes: 0 });
  closeApp(app);
});

test("an edit ends the read status and a second read preserves the edit and the board selection", async () => {
  const app = openApp({ dataDir: tempDir() });
  const first = saveKeyboardRead(app, code, layout());
  const edit = transact(app.db, () => appendRevision(app.db, { layoutId: first.layoutId, expectedHeadId: first.revisionId, origin: "editor", summary: "Edit", layout: layout("B") }));
  expect((await status(app)).state.kind).not.toBe("recovered");
  const second = saveKeyboardRead(app, code, layout());
  expect(first.layoutId).not.toBe(second.layoutId);
  expect(getLayout(app, first.layoutId).revision.id).toBe(edit.id);
  expect(await status(app)).toMatchObject({ layoutId: first.layoutId, otherReads: [{ layoutId: second.layoutId, revisionId: second.revisionId, source: "keyboard" }] });
  expect((await status(app, connected([other]))).otherReads).toBeUndefined();
  expect(saveKeyboardRead(app, code, layout("C")).layoutId).not.toBe(second.layoutId);
  closeApp(app);
});

test("a later cancellation on another config keeps the selected revision’s sync failure visible", async () => {
  const app = openApp({ dataDir: tempDir() });
  const selected = saveKeyboardRead(app, code, layout());
  const another = saveKeyboardRead(app, other, layout("B"));
  function start(saved: typeof selected, now: number) {
    const id = newSyncId();
    claimSync(app.db, { id, boardId, layoutId: saved.layoutId, revisionId: saved.revisionId, boardRevision: "default",
      trigger: "manual", logPath: "logs/sync.log", appliedAt: now, owner: "test", now }, () => true);
    return id;
  }
  finishSync(app.db, start(selected, 10), { status: "failed", failure: "build", error: "Build failed" }, 11);
  finishSync(app.db, start(another, 20), { status: "cancelled", failure: "cancelled", error: "Stopped" }, 21);
  const view = await status(app, connected([code], []));
  expect(view.last?.status).toBe("cancelled");
  expect(view.state).toMatchObject({ kind: "behind", why: "failed", error: "Build failed" });
  closeApp(app);
});

test("old imports retain both IDs and no build marker is inferred from their names", async () => {
  const dataDir = tempDir();
  const db = new Database(databasePath(dataDir));
  db.exec("CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)");
  for (const m of MIGRATIONS.filter(m => m.version <= 24)) {
    db.exec(m.sql);
    db.query("INSERT INTO schema_migrations VALUES (?, ?, 0)").run(m.version, m.name);
  }
  const old = (name: string, source: string) => createLayout(db, { layout: layout(), origin: "import", name, summary: "Imported 1 layers of 46 keys from " + source });
  const first = old("Travel", "Recovered Corne");
  const second = old("Recovered Corne-2", "Recovered Corne");
  old("Recovered Corne", "External");
  db.close();
  const app = openApp({ dataDir });
  const view = await status(app);
  expect(view.state).toEqual({ kind: "recovered", source: "import" });
  expect(view.otherReads).toEqual([{ layoutId: second.layout.id, revisionId: second.revision.id, source: "import" }]);
  expect(saveKeyboardRead(app, code, layout()).layoutId).toBe(first.layout.id);
  expect((await status(app)).state).toEqual({ kind: "recovered", source: "keyboard" });
  expect(listLayouts(app)).toHaveLength(3);
  closeApp(app);
});
