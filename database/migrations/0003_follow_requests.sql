-- SafaSocial migration 0003: private-account follow requests
CREATE TABLE IF NOT EXISTS follow_requests (
 id TEXT PRIMARY KEY,
 requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 target_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 CHECK(requester_id <> target_id),
 UNIQUE(requester_id,target_id)
);
CREATE INDEX IF NOT EXISTS idx_follow_requests_target ON follow_requests(target_id,created_at DESC);
