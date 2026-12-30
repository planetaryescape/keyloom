import type { Database } from "bun:sqlite";

export function recordKeyboardRead(db: Database, revisionId: string, code: string) {
  db.query("INSERT INTO keyboard_reads (revision_id, build_key) VALUES (?, ?) ON CONFLICT(revision_id) DO UPDATE SET build_key = excluded.build_key").run(revisionId, code);
}

type KeyboardReadRow = { layoutId: string; name: string; headRevisionId: string; revisionId: string; code: string | null };

export function keyboardReads(db: Database, board: string) {
  return db.query<KeyboardReadRow, [string]>(`
    SELECT l.id AS layoutId, l.name, l.head_revision_id AS headRevisionId, r.revision_id AS revisionId, r.build_key AS code
    FROM keyboard_reads r JOIN revisions v ON v.id = r.revision_id JOIN layouts l ON l.id = v.layout_id
    WHERE l.board_id = ? AND l.archived_at IS NULL
    ORDER BY l.created_at, l.id
  `).all(board);
}
