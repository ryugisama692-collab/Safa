-- SafaSocial migration 0002: account privacy flag
-- Run once against the existing D1 database before deploying the matching Worker.
ALTER TABLE users ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0 CHECK(is_private IN (0,1));
