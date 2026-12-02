ALTER TABLE challenge_attempts ADD COLUMN hint_region TEXT CHECK (hint_region IS NULL OR json_valid(hint_region));
