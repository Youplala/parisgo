import { ROUNDS } from '../public/play/game-rules.mjs';

// Une seule lecture des parties de l'édition. Seuls les agrégats quittent D1.
const columns = Array.from({ length: ROUNDS }, (_, i) => 'p' + i);
const fields = columns.map((key, i) => `
  json_extract(rounds, '$[${i}].pts') AS ${key},
  json_extract(rounds, '$[${i}].hintCost') AS ${key}_cost`);
const metrics = ['total', ...columns].map((key) => `
  count(*) FILTER (WHERE ${key} > ?) + 1 AS ${key}_rank,
  count(*) FILTER (WHERE ${key} = ?) + 1 AS ${key}_tied,
  round(avg(${key})) AS ${key}_average`);
const hints = columns.map((key) => `count(*) FILTER (WHERE ${key}_cost > 0) AS ${key}_hints`);
const query = `
  WITH peers AS (
    SELECT ${fields.join(', ')}
    FROM challenge_attempts
    WHERE json_extract(game_options, '$.kind') = 'daily' AND json_array_length(rounds) = ${ROUNDS}
      AND json_extract(game_options, '$.date') = ? AND expires_at > ?
      AND photo_ids = ? AND token <> ?
      AND NOT EXISTS (SELECT 1 FROM json_each(rounds) WHERE json_extract(value, '$.guess') IS NULL)
  ), scores AS (
    SELECT *, ${columns.join(' + ')} AS total FROM peers
  )
  SELECT count(*) + 1 AS participants, ${metrics.join(', ')}, ${hints.join(', ')} FROM scores`;

export async function dailyComparison(db, attempt) {
  const points = attempt.rounds.map(({ pts }) => pts);
  const total = points.reduce((sum, pts) => sum + pts, 0);
  const row = await db.prepare(query).bind(
    attempt.date, Date.now(), attempt.photo_ids, attempt.token,
    ...[total, ...points].flatMap((pts) => [pts, pts]),
  ).first();
  const count = row.participants;
  if (count < 5) return { count };
  const summary = (key) => ({
    rank: row[key + '_rank'], tied: row[key + '_tied'], average: row[key + '_average'],
  });
  const rounds = columns.map((key) => ({ ...summary(key), hints: row[key + '_hints'] }));
  return { count, ...summary('total'), rounds };
}
