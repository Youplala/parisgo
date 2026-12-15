import { ROUNDS } from '../public/play/game-rules.mjs';
import { MAX_POINTS } from '../public/play/scoring.mjs';

// Le groupe de référence reste le même pendant toute la partie. Ne lire que les
// photos déjà jouées et ne calculer la distribution des totaux qu'à la fin.
const total = Array.from({ length: ROUNDS }, (_, i) => `json_extract(rounds, '$[${i}].pts')`).join(' + ');
const query = `
  WITH peers AS (
    SELECT rounds FROM challenge_attempts
    WHERE json_extract(game_options, '$.kind') = 'daily' AND json_array_length(rounds) = ${ROUNDS}
      AND json_extract(game_options, '$.date') = ? AND expires_at > ?
      AND photo_ids = ? AND token <> ?
      AND NOT EXISTS (SELECT 1 FROM json_each(rounds) WHERE json_extract(value, '$.guess') IS NULL)
  ), scores AS (
    SELECT j.key AS part, json_extract(j.value, '$.pts') AS pts,
           json_extract(j.value, '$.d') AS metres, json_extract(j.value, '$.hintCost') AS hint
    FROM peers, json_each(peers.rounds) j WHERE j.key < ?
    UNION ALL
    SELECT ${ROUNDS}, ${total}, NULL, NULL FROM peers WHERE ? = ${ROUNDS}
  )
  SELECT part, min(19, cast(pts / (CASE WHEN part = ${ROUNDS} THEN ${ROUNDS} ELSE 1 END * ${MAX_POINTS / 20}) AS INTEGER)) AS bin,
    count(*) AS n, sum(pts) AS points,
    count(*) FILTER (WHERE pts < ?) AS lower,
    count(*) FILTER (WHERE metres > json_extract(?, '$[' || part || ']')) AS farther,
    count(*) FILTER (WHERE metres > 2000) AS far,
    count(*) FILTER (WHERE hint > 0) AS hints,
    count(*) FILTER (WHERE pts = ${MAX_POINTS}) AS perfect
  FROM scores GROUP BY part, bin`;

function rate(n, size) {
  // Réserver 0 % et 100 % aux cas où personne ou tout le monde est concerné.
  if (n === 0 || n === size) return n ? 100 : 0;
  return Math.max(0.1, Math.min(99.9, Math.round(n * 1000 / size) / 10));
}

function summarize(bins, fullGame) {
  const sum = (field) => bins.reduce((acc, bin) => acc + bin[field], 0);
  const size = sum('n');
  // Des tranches plus larges évitent un graphique épars sur les petites éditions.
  const length = size < 20 ? 5 : size < 60 || !fullGame ? 10 : 20;
  const distribution = Array(length).fill(0);
  for (const { bin, n } of bins) distribution[Math.floor(bin * length / 20)] += n;
  const stats = {
    average: Math.round(sum('points') / size),
    distribution: distribution.map((n) => rate(n, size)),
  };
  if (fullGame) {
    // Le top inclut notre score et tous les ex æquo. Arrondir vers le haut.
    const lower = sum('lower');
    const scale = size < 20 ? 20 : 1000;
    const top = Math.ceil((size + 1 - lower) * scale / (size + 1)) * 100 / scale;
    return { ...stats, top, ahead: rate(lower, size) };
  }
  return {
    ...stats, hintRate: rate(sum('hints'), size), perfectRate: rate(sum('perfect'), size),
    farther: rate(sum('farther'), size), overTwoKm: rate(sum('far'), size),
  };
}

export async function dailyComparison(db, attempt) {
  const { rounds } = attempt;
  const sum = rounds.reduce((acc, r) => acc + r.pts, 0);
  const { results } = await db.prepare(query).bind(
    attempt.date, Date.now(), attempt.photo_ids, attempt.token, rounds.length, rounds.length,
    sum, JSON.stringify(rounds.map((r) => r.d)),
  ).all();
  const byPart = (index) => results.filter((row) => row.part === index);
  if (byPart(0).reduce((n, bin) => n + bin.n, 0) < 4) return null;
  const comparison = { rounds: rounds.map((r, i) => r.guess ? summarize(byPart(i), false) : null) };
  if (rounds.length === ROUNDS && rounds.every((r) => r.guess)) {
    Object.assign(comparison, summarize(byPart(ROUNDS), true));
  }
  return comparison;
}
