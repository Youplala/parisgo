ALTER TABLE challenge_attempts ADD COLUMN expires_at INTEGER;

UPDATE challenge_attempts SET expires_at = (unixepoch() + 30 * 86400) * 1000;

CREATE INDEX challenge_attempts_expiry ON challenge_attempts (expires_at);
