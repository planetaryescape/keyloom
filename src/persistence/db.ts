import { Database } from "bun:sqlite";
import { mkdirSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { sep } from "node:path";
import { MIGRATIONS } from "./migrations.ts";
import { databasePath } from "./paths.ts";
import { assertSchemaKnown } from "./schema-guard.ts";

/** Opens (creating if needed) the database in `dir`, in WAL mode, with migrations applied. */
export function openDatabase(dir: string): Database {
  mkdirSync(dir, { recursive: true });
  const db = new Database(databasePath(dir), { create: true, strict: true });
  // busy_timeout first: the server and the CLI can open the same file at once (01).
  db.run("PRAGMA busy_timeout = 5000");
  if (process.env.KEYLOOM_DB_SYNC === "off" && realpathSync(dir).startsWith(realpathSync(tmpdir()) + sep)) db.run("PRAGMA synchronous = OFF");
  enableWal(db);
  db.run("PRAGMA cache_size = -4000");
  db.run("PRAGMA wal_autocheckpoint = 200");
  db.run("PRAGMA foreign_keys = ON");
  try {
    // Before any migration: a database a newer keyloom upgraded is refused, not half-understood (D-455).
    assertSchemaKnown(db, databasePath(dir));
    migrate(db);
  } catch (err) {
    db.close();
    throw err;
  }
  return db;
}

/**
 * Switching a new file to WAL needs an exclusive lock, and SQLite returns SQLITE_BUSY for that at
 * once instead of waiting out busy_timeout. Two processes opening a fresh database together
 * (the server and a CLI import) would otherwise fail, so retry for a few seconds.
 */
function enableWal(db: Database): void {
  const deadline = Date.now() + 5000;
  for (;;) {
    try {
      db.run("PRAGMA journal_mode = WAL");
      return;
    } catch (err) {
      if ((err as { code?: string }).code !== "SQLITE_BUSY" || Date.now() > deadline) throw err;
      Bun.sleepSync(25);
    }
  }
}

export function migrate(db: Database): void {
  db.run("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)");
  // Rebuilding a table (SQLite can't add a foreign key in place) means dropping a table other
  // tables reference, which needs foreign keys off, and the pragma is a no-op inside a transaction.
  // The check below stands in for the enforcement while it is off.
  db.run("PRAGMA foreign_keys = OFF");
  try {
    for (const m of MIGRATIONS) {
      // The applied check is inside the write transaction, so two processes starting together
      // can't both run the same migration.
      db.transaction(() => {
        const applied = db.query("SELECT 1 FROM schema_migrations WHERE version = ?").get(m.version);
        if (applied) return;
        db.exec(m.sql);
        const broken = db.query("PRAGMA foreign_key_check").all();
        if (broken.length > 0) throw new Error(`migration ${m.name} left ${broken.length} foreign key violations`);
        db.query("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(m.version, m.name, Date.now());
      }).immediate();
    }
  } finally {
    db.run("PRAGMA foreign_keys = ON");
  }
}
