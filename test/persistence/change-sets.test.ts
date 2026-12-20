import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { importOryxSource } from "../../src/firmware/qmk/import.ts";
import { applyOps } from "../../src/layout/apply-ops.ts";
import { type ChangeOp, ChangeOpSchema } from "../../src/layout/change.ts";
import { staleConflicts } from "../../src/layout/stale.ts";
import { type ChangeSetRow, findChangeSet, insertChangeSet, listChangeSets, markApplied, markRejected } from "../../src/persistence/change-sets.ts";
import { migrate, openDatabase } from "../../src/persistence/db.ts";
import { createLayout, findRevision } from "../../src/persistence/layouts.ts";
import { MIGRATIONS } from "../../src/persistence/migrations.ts";
import { HeadMovedError, appendRevision } from "../../src/persistence/revisions.ts";
import { transact } from "../../src/persistence/transaction.ts";
import { FIXTURE_DIR, moonlander } from "../helpers/board.ts";
import { tempDir } from "../helpers/tmp.ts";

const board = await moonlander();
const { layout } = await importOryxSource(FIXTURE_DIR, board.definition);
const ops: ChangeOp[] = [{ op: "setBinding", at: { layerId: "layer-0", position: 6 }, binding: { kind: "key", code: "F17" } }];

function fresh() {
  const db = openDatabase(tempDir());
  const created = createLayout(db, { name: "l", layout, summary: "Imported", origin: "import" });
  return { db, ...created };
}

describe("migration 0002", () => {
  test("rebuilds revisions with its foreign key and keeps the data, on a database that is at version 1", () => {
    const db = new Database(":memory:", { strict: true });
    db.run("PRAGMA foreign_keys = ON");
    db.run("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)");
    const first = MIGRATIONS[0];
    if (!first) throw new Error("no migrations");
    db.exec(first.sql);
    db.query("INSERT INTO schema_migrations VALUES (1, ?, 0)").run(first.name);
    // Two revisions in a chain, written the way version 1 wrote them.
    db.transaction(() => {
      db.run("PRAGMA defer_foreign_keys = ON");
      db.query("INSERT INTO layouts VALUES ('lay_a', 'zsa/moonlander', 'a', 'rev_2', 1, 2)").run();
      db.query("INSERT INTO revisions VALUES ('rev_1', 'lay_a', NULL, '{\"n\":1}', 'import', NULL, NULL, 'one', 1)").run();
      db.query("INSERT INTO revisions VALUES ('rev_2', 'lay_a', 'rev_1', '{\"n\":2}', 'undo', NULL, 'rev_1', 'two', 2)").run();
    })();

    migrate(db);

    expect(db.query("SELECT id, parent_id, document, origin, undoes_revision_id, summary FROM revisions ORDER BY id").all()).toEqual([
      { id: "rev_1", parent_id: null, document: '{"n":1}', origin: "import", undoes_revision_id: null, summary: "one" },
      { id: "rev_2", parent_id: "rev_1", document: '{"n":2}', origin: "undo", undoes_revision_id: "rev_1", summary: "two" },
    ]);
    expect(db.query("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.query("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
    expect((db.query("SELECT COUNT(*) AS n FROM schema_migrations").get() as { n: number }).n).toBe(MIGRATIONS.length);
    expect(db.query("SELECT name FROM sqlite_master WHERE name = 'revisions_layout'").all()).toHaveLength(1);
    expect(db.query("SELECT name FROM sqlite_master WHERE name = 'revisions_new'").all()).toHaveLength(0);
    // The new table enforces what the old one only documented.
    expect(() => db.query("INSERT INTO revisions VALUES ('rev_3', 'lay_a', 'rev_2', '{}', 'editor', 'cs_missing', NULL, 'x', 3)").run()).toThrow(/FOREIGN KEY/);
    // And the tables that reference revisions still resolve to the rebuilt one.
    expect(() => db.query("UPDATE layouts SET head_revision_id = 'rev_missing'").run()).toThrow(/FOREIGN KEY/);
    db.close();
  });

  test("a migration that leaves a foreign key violation is rolled back, and keys come back on", () => {
    const db = new Database(":memory:", { strict: true });
    db.run("PRAGMA foreign_keys = ON");
    db.run("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)");
    const first = MIGRATIONS[0];
    if (!first) throw new Error("no migrations");
    db.exec(first.sql);
    db.query("INSERT INTO schema_migrations VALUES (1, ?, 0)").run(first.name);
    db.run("PRAGMA foreign_keys = OFF");
    db.query("INSERT INTO revisions VALUES ('rev_1', 'lay_missing', NULL, '{}', 'import', NULL, NULL, 'one', 1)").run();
    db.run("PRAGMA foreign_keys = ON");
    expect(() => migrate(db)).toThrow(/foreign key violations/);
    expect(db.query("SELECT COUNT(*) AS n FROM schema_migrations").get()).toEqual({ n: 1 });
    expect(db.query("SELECT name FROM sqlite_master WHERE name = 'change_sets'").all()).toHaveLength(0);
    expect(db.query("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
    db.close();
  });
});

test("a hold copy and a tap swap stay distinct and an earlier reader sees equivalent bindings in order", () => {
  const { db, layout: row, revision } = fresh();
  const a = { layerId: "layer-0", position: 26 };
  const b = { layerId: "layer-0", position: 30 };
  const c = { layerId: "layer-0", position: 6 };
  const requested: ChangeOp[] = [
    { op: "setBinding", at: c, binding: { kind: "key", code: "F17" } },
    { op: "swapTaps", a, b },
    { op: "swapTaps", a: b, b: c },
    { op: "copyHold", from: b, to: c },
    { op: "setBinding", at: a, binding: { kind: "key", code: "P" } },
  ];
  for (const source of ["editor", "agent"] as const) {
    const cs = insertChangeSet(db, { layoutId: row.id, baseRevisionId: revision.id, source, ops: requested, explanation: "Keep the holds", validation: { ok: true }, status: source === "editor" ? "applied" : "proposed" });
    expect(findChangeSet(db, cs.id)?.ops).toEqual(requested);
    const raw = db.query<{ ops: string }, [string]>("SELECT ops FROM change_sets WHERE id = ?").get(cs.id);
    if (!raw) throw new Error("Missing change set");
    const earlier = ChangeOpSchema.array().parse(JSON.parse(raw.ops));
    expect(earlier.slice(-7).map((op) => op.op)).toEqual(Array(7).fill("setBinding"));
    if (source === "editor") expect(earlier).toHaveLength(7);
    else expect(earlier.length).toBeGreaterThan(7);
    const expected = applyOps(layout, requested);
    expect(expected.ok).toBe(true);
    expect(applyOps(layout, earlier)).toEqual(expected);
    const edited = applyOps(layout, [{ op: "setBinding", at: b, binding: { kind: "key", code: "Z" } }]);
    if (!edited.ok) throw new Error(edited.error.message);
    expect(staleConflicts(layout, edited.layout, earlier)).toEqual(staleConflicts(layout, edited.layout, requested));
  }
  db.close();
});

test("an earlier writer checks the original source, profile and inherited timing before applying a saved hold", () => {
  const { db, layout: row, revision } = fresh();
  const from = { layerId: "layer-0", position: 30 };
  const to = { layerId: "layer-0", position: 6 };
  const source = layout.layers[0]!.bindings[from.position]!;
  if (source.kind !== "holdTap") throw new Error("Expected a hold");
  const profile = layout.holdTapProfiles.find((p) => p.id === source.profileId)!;
  const request: ChangeOp[] = [{ op: "copyHold", from, to }];
  const cs = insertChangeSet(db, { layoutId: row.id, baseRevisionId: revision.id, source: "agent", ops: request, explanation: "Keep the letter", validation: { ok: true }, status: "proposed" });
  const raw = db.query<{ ops: string }, [string]>("SELECT ops FROM change_sets WHERE id = ?").get(cs.id)!;
  const earlier = ChangeOpSchema.array().parse(JSON.parse(raw.ops));
  expect(earlier.some((op) => op.op === "copyHold")).toBe(false);
  expect(applyOps(layout, earlier)).toEqual(applyOps(layout, request));
  expect(findChangeSet(db, cs.id)?.ops).toEqual(request);
  const check = (op: ChangeOp, conflict: boolean) => {
    const next = applyOps(layout, [op]);
    if (!next.ok) throw new Error(next.error.message);
    const current = staleConflicts(layout, next.layout, request);
    expect(current.length > 0).toBe(conflict);
    expect(staleConflicts(layout, next.layout, earlier)).toEqual(current);
    if (!conflict) expect(applyOps(next.layout, earlier)).toEqual(applyOps(next.layout, request));
  };
  check({ op: "setBinding", at: from, binding: { kind: "key", code: "Z" } }, true);
  check({ op: "setBinding", at: to, binding: { kind: "key", code: "Y" } }, true);
  check({ op: "upsertHoldTapProfile", profile: { ...profile, options: { ...profile.options, TAPPING_TERM: 217 } } }, true);
  expect(profile.options.TAPPING_TERM).toBeUndefined();
  check({ op: "setFirmwareSetting", setting: { firmware: "qmk", key: "TAPPING_TERM", value: 227 } }, true);
  check({ op: "removeFirmwareSetting", firmware: "qmk", key: "PERMISSIVE_HOLD" }, profile.options.PERMISSIVE_HOLD === undefined);
  check({ op: "setFirmwareSetting", setting: { firmware: "qmk", key: "RGBLIGHT_LIMIT_VAL", value: 114 } }, false);
  markApplied(db, cs, { ok: true });
  const saved = db.query<{ ops: string }, [string]>("SELECT ops FROM change_sets WHERE id = ?").get(cs.id)!;
  expect(ChangeOpSchema.array().parse(JSON.parse(saved.ops))).toEqual(earlier.slice(-1));
  expect(findChangeSet(db, cs.id)?.ops).toEqual(request);
  db.close();
});

test("the writer owns hold checks and a misplaced check cannot hide a key edit", () => {
  const { db, layout: row, revision } = fresh();
  const at = { layerId: "layer-0", position: 6 };
  const edit = { op: "setBinding", at, binding: { kind: "key", code: "F17" } } as const;
  const marked = { ...edit, holdRead: true };
  const cs = insertChangeSet(db, { layoutId: row.id, baseRevisionId: revision.id, source: "agent", ops: [marked], explanation: "Set F17", validation: { ok: true }, status: "proposed" });
  expect(cs.ops).toEqual([edit]);
  for (const malformed of [[marked], [edit, marked], [{ ...marked, holdFrom: at }], [{ ...marked, tapSwap: "first" }, edit]]) {
    db.query("UPDATE change_sets SET ops = ? WHERE id = ?").run(JSON.stringify(malformed), cs.id);
    expect(() => findChangeSet(db, cs.id)).toThrow(/hold (check|copy)/);
  }
  db.close();
});

describe("appendRevision", () => {
  test("writes a child of the head and moves the head, in a way a later read sees", () => {
    const { db, layout: row, revision } = fresh();
    const next = transact(db, () => appendRevision(db, { layoutId: row.id, expectedHeadId: revision.id, layout, origin: "editor", summary: "s" }));
    expect(next).toMatchObject({ parentId: revision.id, origin: "editor", summary: "s" });
    expect(db.query("SELECT head_revision_id FROM layouts WHERE id = ?").get(row.id)).toEqual({ head_revision_id: next.id });
    expect(findRevision(db, row.id, next.id)?.layout).toEqual(layout);
    db.close();
  });

  test("refuses to extend a head that is not the one the caller read, and writes nothing", () => {
    const { db, layout: row, revision } = fresh();
    expect(() => transact(db, () => appendRevision(db, { layoutId: row.id, expectedHeadId: "rev_other", layout, origin: "editor", summary: "s" }))).toThrow(HeadMovedError);
    expect(db.query("SELECT COUNT(*) AS n FROM revisions").get()).toEqual({ n: 1 });
    expect(db.query("SELECT head_revision_id FROM layouts").get()).toEqual({ head_revision_id: revision.id });
    db.close();
  });

  test("a change set can be referenced by the revision it produced", () => {
    const { db, layout: row, revision } = fresh();
    const cs = insertChangeSet(db, { layoutId: row.id, baseRevisionId: revision.id, source: "editor", ops, explanation: "e", validation: { ok: true }, status: "applied" });
    const next = transact(db, () => appendRevision(db, { layoutId: row.id, expectedHeadId: revision.id, layout, origin: "editor", summary: "s", changeSetId: cs.id }));
    expect(db.query("SELECT change_set_id FROM revisions WHERE id = ?").get(next.id)).toEqual({ change_set_id: cs.id });
    expect(() => transact(db, () => appendRevision(db, { layoutId: row.id, expectedHeadId: next.id, layout, origin: "editor", summary: "s", changeSetId: "cs_ghost" }))).toThrow(/FOREIGN KEY/);
    db.close();
  });
});

describe("change set repository", () => {
  const make = (db: Database, layoutId: string, baseRevisionId: string, extra: Partial<Parameters<typeof insertChangeSet>[1]> = {}): ChangeSetRow =>
    insertChangeSet(db, { layoutId, baseRevisionId, source: "editor", ops, explanation: "e", validation: { ok: true }, status: "proposed", ...extra });

  test("round-trips ops, tradeoffs and validation", () => {
    const { db, layout: row, revision } = fresh();
    const cs = make(db, row.id, revision.id);
    expect(cs).toMatchObject({ status: "proposed", source: "editor", ops, tradeoffs: { gains: [], costs: [] }, validation: { ok: true }, conversationId: null, decidedAt: null });
    expect(cs.id).toMatch(/^cs_[0-9A-Z]{26}$/);
    expect(findChangeSet(db, cs.id)).toEqual(cs);
    expect(findChangeSet(db, "cs_none")).toBeUndefined();
    db.close();
  });

  test("lists newest first and filters by status", () => {
    const { db, layout: row, revision } = fresh();
    const a = make(db, row.id, revision.id);
    const b = make(db, row.id, revision.id);
    markRejected(db, a.id);
    expect(listChangeSets(db, row.id).map((c) => c.id)).toEqual([b.id, a.id]);
    expect(listChangeSets(db, row.id, { status: "rejected" }).map((c) => c.id)).toEqual([a.id]);
    expect(findChangeSet(db, a.id)?.decidedAt).not.toBeNull();
    db.close();
  });

  test("applying one member of a proposal group supersedes the others, and only the proposed ones", () => {
    const { db, layout: row, revision } = fresh();
    const [a, b, c, other] = [
      make(db, row.id, revision.id, { proposalGroup: "g" }), make(db, row.id, revision.id, { proposalGroup: "g" }),
      make(db, row.id, revision.id, { proposalGroup: "g" }), make(db, row.id, revision.id, { proposalGroup: "h" }),
    ] as [ChangeSetRow, ChangeSetRow, ChangeSetRow, ChangeSetRow];
    markRejected(db, c.id);
    markApplied(db, a, { ok: true, again: true });
    expect(findChangeSet(db, a.id)).toMatchObject({ status: "applied", validation: { ok: true, again: true } });
    expect(findChangeSet(db, b.id)?.status).toBe("superseded");
    expect(findChangeSet(db, c.id)?.status).toBe("rejected");
    expect(findChangeSet(db, other.id)?.status).toBe("proposed");
    db.close();
  });

  test("only the writer can mark a pair and a broken pair cannot silently turn into a one-key edit", () => {
    const { db, layout: row, revision } = fresh();
    const one = { op: "setBinding", at: { layerId: "layer-0", position: 26 }, binding: { kind: "key", code: "P" } } as const;
    const tagged = { ...one, tapSwap: "first" };
    const cs = insertChangeSet(db, { layoutId: row.id, baseRevisionId: revision.id, source: "editor", ops: [tagged], explanation: "Keep P", validation: { ok: true }, status: "applied" });
    expect(cs.ops).toEqual([one]);
    for (const malformed of [[tagged], [{ ...one, tapSwap: "second" }], [tagged, one], [tagged, tagged]]) {
      db.query("UPDATE change_sets SET ops = ? WHERE id = ?").run(JSON.stringify(malformed), cs.id);
      expect(() => findChangeSet(db, cs.id)).toThrow("Incomplete tap swap");
    }
    db.close();
  });

  test("a stored op that no longer parses fails loudly instead of being coerced", () => {
    const { db, layout: row, revision } = fresh();
    const cs = make(db, row.id, revision.id);
    db.query("UPDATE change_sets SET ops = ? WHERE id = ?").run('[{"op":"teleport"}]', cs.id);
    expect(() => findChangeSet(db, cs.id)).toThrow();
    db.close();
  });
});
