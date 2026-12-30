CREATE TABLE keyboard_reads (
  revision_id TEXT PRIMARY KEY REFERENCES revisions(id) ON DELETE CASCADE,
  build_key TEXT CHECK (length(build_key) = 12)
);

INSERT INTO keyboard_reads (revision_id)
SELECT r.id FROM revisions r JOIN layouts l ON l.id = r.layout_id
WHERE l.board_id = 'keebart/corne-choc-pro-bt'
  AND r.origin = 'import' AND r.parent_id IS NULL AND l.copied_from_layout_id IS NULL
  AND r.summary = 'Imported ' || json_array_length(r.document, '$.layers') || ' layers of 46 keys from Recovered Corne';
