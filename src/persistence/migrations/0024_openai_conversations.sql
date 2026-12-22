CREATE TABLE conversations_next (
  id TEXT PRIMARY KEY,
  layout_id TEXT NOT NULL REFERENCES layouts(id),
  title TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  provider TEXT NOT NULL DEFAULT 'anthropic' CHECK (provider IN ('anthropic','openrouter','codex','openai')),
  model TEXT NULL,
  endpoint TEXT NULL,
  CHECK ((provider = 'openai') = (endpoint IS NOT NULL))
);
INSERT INTO conversations_next (id, layout_id, title, created_at, provider, model)
  SELECT id, layout_id, title, created_at, provider, model FROM conversations;
DROP TABLE conversations;
ALTER TABLE conversations_next RENAME TO conversations;
CREATE INDEX conversations_layout ON conversations(layout_id, created_at);
