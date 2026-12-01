import { distanceMetres, ROUNDS, spread } from '../public/play/daily.mjs';
import { pointsFor } from '../public/play/scoring.mjs';

const BASE = '/api/challenges';
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const error = (code, status) => json({ error: code }, status);
const score = (rounds) => rounds.reduce((sum, round) => sum + round.pts, 0);

async function catalog(env, url) {
  const response = await env.ASSETS.fetch(new URL('/play/photos.json', url));
  if (!response.ok) throw new Error('Catalogue indisponible');
  const { photos } = await response.json();
  return new Map(photos.map((photo) => [photo.id, photo]));
}

function pickPhotos(photos) {
  const ordered = [...photos.values()];
  for (let i = ordered.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
  }
  const picked = spread(ordered, ROUNDS, 1200);
  return (picked.length === ROUNDS ? picked : ordered.slice(0, ROUNDS)).map(({ id }) => id);
}

function readAttempt(row) {
  return row && { ...row, ids: JSON.parse(row.photo_ids), rounds: JSON.parse(row.rounds) };
}

async function findAttempt(db, token) {
  return readAttempt(await db.prepare('SELECT * FROM challenge_attempts WHERE token = ?').bind(token).first());
}

async function findInvitation(db, id) {
  return readAttempt(await db.prepare(`SELECT photo_ids, rounds FROM challenge_attempts
    WHERE share_id = ? AND json_array_length(rounds) = ?`).bind(id, ROUNDS).first());
}

function attemptState(attempt, photos) {
  const index = attempt.rounds.length;
  const complete = index === ROUNDS;
  const photo = photos.get(attempt.ids[index]);
  return {
    rounds: attempt.rounds.map((round, i) => ({
      ...round,
      photo: photos.get(attempt.ids[i]) ?? { unavailable: true },
    })),
    nextPhoto: complete ? null : photo ? { before: photo.before, author1970: photo.author1970 } : { unavailable: true },
    shareId: complete ? attempt.share_id : null,
    opponent: attempt.opponent_score,
  };
}

async function requestBody(request) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return null;
  const body = await request.text();
  if (body.length > 1024) return null;
  try { return JSON.parse(body); } catch { return null; }
}

async function startAttempt(request, env) {
  const body = await requestBody(request);
  if (!body || (body.invite !== null && !(typeof body.invite === 'string' && ID.test(body.invite)))) return error('invalid_request', 400);
  const invitation = body.invite ? await findInvitation(env.DB, body.invite) : null;
  if (body.invite && !invitation) return error('not_found', 404);
  const photos = await catalog(env, request.url);
  const ids = invitation?.ids ?? pickPhotos(photos);
  if (ids.length !== ROUNDS || ids.some((id) => !photos.has(id))) return error('photos_unavailable', 409);
  const attempt = {
    token: crypto.randomUUID(), share_id: crypto.randomUUID(), ids, rounds: [],
    opponent_score: invitation ? score(invitation.rounds) : null,
  };
  await env.DB.prepare('INSERT INTO challenge_attempts (token, share_id, photo_ids, opponent_score) VALUES (?, ?, ?, ?)')
    .bind(attempt.token, attempt.share_id, JSON.stringify(ids), attempt.opponent_score).run();
  return json({ token: attempt.token, ...attemptState(attempt, photos) }, 201);
}

function isGuess(point) {
  return point !== null && Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90
    && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}

async function submitGuess(request, db, attempt, photos) {
  const body = await requestBody(request);
  const number = body?.number;
  if (!Number.isInteger(number) || number < 1 || number > ROUNDS || !(body.guess === null || isGuess(body.guess))) {
    return error('invalid_request', 400);
  }
  const index = number - 1;
  if (index > attempt.rounds.length) return error('round_out_of_order', 409);
  if (index < attempt.rounds.length) return json(attemptState(attempt, photos));

  const photo = photos.get(attempt.ids[index]);
  const guess = photo && body.guess ? { lat: body.guess.lat, lon: body.guess.lon } : null;
  const distance = guess ? distanceMetres(guess, photo) : null;
  const round = { guess, d: distance == null ? null : Math.round(distance), pts: pointsFor(distance), reason: guess ? '' : 'photo' };
  const rounds = [...attempt.rounds, round];
  // Deux onglets peuvent valider ensemble. Seule la première écriture gagne.
  const result = await db.prepare(`UPDATE challenge_attempts SET rounds = ?
    WHERE token = ? AND json_array_length(rounds) = ?`).bind(JSON.stringify(rounds), attempt.token, index).run();
  const saved = result.meta.changes ? { ...attempt, rounds } : await findAttempt(db, attempt.token);
  return json(attemptState(saved, photos));
}

async function handle(request, env) {
  const { pathname } = new URL(request.url);
  const { method } = request;
  if (pathname === '/play/challenge-config.mjs') {
    return new Response('export const verifiedChallenges = true;', {
      headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  if (pathname === BASE && method === 'POST') return startAttempt(request, env);
  if ((pathname === BASE + '/current' && method === 'GET') || (pathname === BASE + '/current/guess' && method === 'POST')) {
    const authorization = request.headers.get('Authorization');
    const token = authorization?.startsWith('Bearer ') && authorization.slice(7);
    if (!token || !ID.test(token)) return error('not_found', 404);
    const attempt = await findAttempt(env.DB, token);
    if (!attempt) return error('not_found', 404);
    const photos = await catalog(env, request.url);
    return method === 'GET' ? json(attemptState(attempt, photos)) : submitGuess(request, env.DB, attempt, photos);
  }
  const invitationId = pathname.startsWith(BASE + '/') && pathname.slice(BASE.length + 1);
  if (method === 'GET' && ID.test(invitationId)) {
    const invitation = await findInvitation(env.DB, invitationId);
    return invitation ? json({ score: score(invitation.rounds) }) : error('not_found', 404);
  }
  if (pathname.startsWith('/api/')) return error('not_found', 404);
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env); } catch { return error('unavailable', 503); }
  },
};
