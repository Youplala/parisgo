CREATE INDEX daily_completed_by_date
  ON challenge_attempts(json_extract(game_options, '$.date'), expires_at)
  WHERE json_extract(game_options, '$.kind') = 'daily' AND json_array_length(rounds) = 5;
