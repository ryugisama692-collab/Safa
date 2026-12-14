-- Add threaded replies to SafaSocial comments.
ALTER TABLE comments ADD COLUMN parent_id TEXT REFERENCES comments(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_comments_parent_created ON comments(parent_id, created_at);
