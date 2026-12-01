ALTER TABLE challenge_attempts ADD COLUMN game_options TEXT NOT NULL DEFAULT '{}';
ALTER TABLE challenge_attempts ADD COLUMN hint_cost INTEGER NOT NULL DEFAULT 0 CHECK (hint_cost IN (0, 500, 1000));

CREATE TABLE daily_draws (
  day TEXT PRIMARY KEY NOT NULL,
  photo_ids TEXT NOT NULL CHECK (json_array_length(photo_ids) = 5)
) STRICT;
