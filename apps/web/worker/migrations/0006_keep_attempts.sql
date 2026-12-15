ALTER TABLE challenge_attempts ADD COLUMN created_at INTEGER;

UPDATE challenge_attempts SET created_at = expires_at - 30 * 86400000;
