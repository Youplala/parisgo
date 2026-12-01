CREATE TABLE challenge_attempts (
  token TEXT PRIMARY KEY NOT NULL,
  share_id TEXT UNIQUE NOT NULL,
  photo_ids TEXT NOT NULL CHECK (json_array_length(photo_ids) = 5),
  rounds TEXT NOT NULL DEFAULT '[]' CHECK (json_array_length(rounds) BETWEEN 0 AND 5),
  opponent_score INTEGER CHECK (opponent_score BETWEEN 0 AND 25000)
) STRICT;
