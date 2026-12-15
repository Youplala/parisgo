import { distanceMetres, isDailyDate, ROUNDS } from '../public/play/game-rules.mjs';
import { distanceToSquare } from '../public/play/mission.mjs';
import { MAX_POINTS, pointsFor } from '../public/play/scoring.mjs';
import { DEFAULT_SETTINGS, HINT_FULL_COST, HINT_PEEK_COST, normalizeGameStorage } from '../public/play/storage.mjs';
import { hintBounds, normalizeHintRegion } from '../public/play/hint-region.mjs';
import { freeIds, lobby, photos, serverDailyIds } from './catalog.mjs';
import { dailyComparison } from './daily-comparison.mjs';

const BASE = '/api/challenges';
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const REVEALED_PHOTO = /^\/api\/challenges\/photos\/([\w-]+)\/(before|after)$/;
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const error = (code, status) => json({ error: code }, status);
const score = (rounds) => rounds.reduce((sum, round) => sum + round.pts, 0);
const observatoirePhoto = /^(observatoire-photo\.paris|opppp\.cartes\.xyz)\/uploads\/opppp\/images\/elements\/[a-z\d._%-]+\.(?:png|jpe?g)$/i;
const archivePhoto = /^bibliotheques-specialisees\.paris\.fr\/in\/dz\/thumb\/(256|512)\/[a-z\d_/-]+\.jpg$/i;
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const hints = [HINT_PEEK_COST, HINT_FULL_COST];
const PHOTO_WIDTH = 1600;
// Les parties sont conservées. Celles créées sous l’ancienne règle gardent leur échéance de 30 jours.
const NEVER = Date.UTC(9999, 11, 31);

function readAttempt(row) {
  if (!row) return null;
  const { kind = 'free', date = '', settings = DEFAULT_SETTINGS } = JSON.parse(row.game_options);
  return { ...row, ids: JSON.parse(row.photo_ids), rounds: JSON.parse(row.rounds), kind, date, settings };
}

function hintOffset(attempt, index) {
  // Les jokers déjà utilisés avant le choix de zone conservent leur bande.
  return 14 + (parseInt(attempt.token.slice(index, index + 2), 16) % 49);
}

async function findAttempt(db, token) {
  return readAttempt(await db.prepare('SELECT * FROM challenge_attempts WHERE token = ? AND expires_at > ?')
    .bind(token, Date.now()).first());
}

async function findInvitation(db, id) {
  return readAttempt(await db.prepare(`SELECT photo_ids, rounds, game_options FROM challenge_attempts
    WHERE share_id = ? AND expires_at > ? AND json_array_length(rounds) = ?`).bind(id, Date.now(), ROUNDS).first());
}

function attemptState(attempt) {
  const index = attempt.rounds.length;
  const complete = index === ROUNDS;
  const photo = photos.get(attempt.ids[index]);
  return {
    kind: attempt.kind,
    date: attempt.date,
    settings: attempt.settings,
    rounds: attempt.rounds.map((round, i) => ({
      ...round,
      photo: photos.get(attempt.ids[i]) ?? { unavailable: true },
    })),
    nextPhoto: complete ? null : {
      unavailable: !photo, mission: !!photo?.bounds, hasHint: !!photo?.after && !attempt.settings.modes.blink,
      ...(photo?.bounds && attempt.settings.area === 'quartier' && photo.arr !== attempt.settings.arr ? { allParis: true } : {}),
      hintCost: attempt.hint_cost, stripX: hintOffset(attempt, index) / 100,
      ...(attempt.hint_region ? { hintRegion: JSON.parse(attempt.hint_region) } : {}),
    },
    shareId: complete ? attempt.share_id : null,
    opponent: attempt.opponent_score,
  };
}

async function currentResult(db, attempt) {
  const state = attemptState(attempt);
  if (attempt.kind === 'daily' && attempt.rounds.some((round) => round.guess)) {
    // Un problème de classement ne doit pas masquer le score déjà enregistré.
    const comparison = await dailyComparison(db, attempt).catch(() => null);
    if (comparison) state.comparison = comparison;
  }
  return json(state);
}

async function loadCurrentPhoto(images, attempt, query) {
  const number = attempt.rounds.length + 1;
  if (number > ROUNDS || query.get('round') !== String(number)) return error('round_out_of_order', 409);
  return relayPhoto(images, photos.get(attempt.ids[number - 1])?.before);
}

function photoResponse(body, type) {
  return new Response(body, { headers: {
    'Content-Type': type,
    'Cache-Control': 'private, no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
  } });
}

const photoType = (response) => {
  const type = response?.ok && response.headers.get('Content-Type')?.split(';')[0];
  return imageTypes.has(type) ? type : null;
};

/** Secours si Photon refuse une photo : Cloudflare réduit l’original et retire sa position. */
async function resizePhoto(images, imageSource) {
  try {
    const original = await fetch('https://' + imageSource, { redirect: 'manual', signal: AbortSignal.timeout(9000) });
    if (!photoType(original)) {
      await original.body?.cancel();
      return error('photo_unavailable', 502);
    }
    const resized = await images.input(original.body).transform({ width: PHOTO_WIDTH, fit: 'scale-down' })
      .output({ format: 'image/webp', quality: 85 });
    return photoResponse(resized.image(), 'image/webp');
  } catch { return error('photo_unavailable', 502); }
}

async function relayPhoto(images, source, crop, width = PHOTO_WIDTH) {
  if (!source || !(observatoirePhoto.test(source) || archivePhoto.test(source))) return error('photo_unavailable', 404);

  // Photon retire les métadonnées et applique l’orientation avant le redimensionnement.
  const params = new URLSearchParams({ ssl: '1', w: String(width), strip: 'all' });
  if (crop) params.set('crop', crop);
  // The new Observatoire website does not serve the original upload directory.
  // Use its working upload host instead of relying on old Photon cache entries.
  const imageSource = source.replace(/^observatoire-photo\.paris\/uploads\//, 'opppp.cartes.xyz/uploads/');
  const upstream = await fetch('https://i0.wp.com/' + imageSource + '?' + params, {
    redirect: 'manual', signal: AbortSignal.timeout(9000),
  }).catch(() => null);
  const type = photoType(upstream);
  if (type) return photoResponse(upstream.body, type);
  await upstream?.body?.cancel();
  // Le secours ne recadre pas : le joker ciblé reste alors indisponible, sans coûter de points.
  // La Bibliothèque historique refuse les accès directs : seul l’Observatoire est concerné.
  return crop || !observatoirePhoto.test(source) ? error('photo_unavailable', 502) : resizePhoto(images, imageSource);
}

/** Les photos déjà révélées, quand le navigateur n’a pas pu les charger chez Photon. */
async function loadRevealedPhoto(images, id, side) {
  const response = await relayPhoto(images, photos.get(id)?.[side]);
  if (response.ok) {
    response.headers.set('Cache-Control', 'public, max-age=86400');
    response.headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  }
  return response;
}

async function unlockHint(request, { DB: db, IMAGES: images }, attempt) {
  const body = await requestBody(request);
  const index = attempt.rounds.length;
  const selectedRegion = normalizeHintRegion(body?.region);
  if (!hints.includes(body?.cost) || body?.number !== index + 1 || index >= ROUNDS
    || (body.region != null && !selectedRegion)) return error('invalid_request', 400);
  const photo = photos.get(attempt.ids[index]);
  if (!photo?.after || attempt.settings.modes.blink) return error('hint_unavailable', 404);
  for (let tries = 0; tries < 3; tries++) {
    const cost = Math.max(body.cost, attempt.hint_cost);
    const region = attempt.hint_cost ? attempt.hint_region
      : cost === HINT_PEEK_COST && selectedRegion ? JSON.stringify(selectedRegion) : null;
    const savedRegion = region && JSON.parse(region);
    const bounds = hintBounds(savedRegion, hintOffset(attempt, index));
    const crop = cost === HINT_PEEK_COST ? `${bounds.x},${bounds.y},${bounds.w},${bounds.h}` : null;
    // Photon recadre l’image après l’avoir redimensionnée.
    const width = crop && savedRegion?.type !== 'band' ? Math.round(bounds.w / 100 * PHOTO_WIDTH) : PHOTO_WIDTH;
    const image = await relayPhoto(images, photo.after, crop, width);
    if (!image.ok) return image;
    // Deux onglets doivent recevoir la même zone lorsque le premier joker est confirmé.
    const result = await db.prepare(`UPDATE challenge_attempts SET hint_cost = ?, hint_region = ?
      WHERE token = ? AND expires_at > ? AND json_array_length(rounds) = ? AND hint_cost = ?`)
      .bind(cost, region, attempt.token, Date.now(), index, attempt.hint_cost).run();
    if (result.meta.changes) {
      image.headers.set('X-Parisdle-Hint-Cost', String(cost));
      if (region) image.headers.set('X-Parisdle-Hint-Region', region);
      return image;
    }
    await image.body?.cancel();
    attempt = await findAttempt(db, attempt.token);
    if (!attempt || attempt.rounds.length !== index) break;
  }
  return error('round_out_of_order', 409);
}

async function requestBody(request) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return null;
  const body = await request.text();
  if (body.length > 16384) return null;
  try { return JSON.parse(body); } catch { return null; }
}

async function startAttempt(request, env) {
  const body = await requestBody(request);
  if (!body || (body.invite != null && !(typeof body.invite === 'string' && ID.test(body.invite)))
    || (body.date != null && !(typeof body.date === 'string' && isDailyDate(body.date)))) return error('invalid_request', 400);
  if ([body.invite, body.date, body.legacy].filter((value) => value != null).length > 1) return error('invalid_request', 400);
  const invitation = body.invite ? await findInvitation(env.DB, body.invite) : null;
  if (body.invite && !invitation) return error('not_found', 404);
  const { settings, seen } = normalizeGameStorage({ settings: body.settings, seen: body.seen }).data;
  const kind = body.date ? 'daily' : invitation || body.legacy ? 'challenge' : 'free';
  const options = { kind, date: body.date ?? '', settings: body.date ? DEFAULT_SETTINGS : invitation?.settings ?? settings };
  let ids;
  if (body.date) ids = await serverDailyIds(env.DB, body.date, env.PROTECTED_FROM);
  else if (invitation) ids = invitation.ids;
  else if (body.legacy) ids = body.legacy.ids;
  else ids = freeIds(settings, seen);
  if (!Array.isArray(ids) || ids.length !== ROUNDS || new Set(ids).size !== ROUNDS
    || (!body.date && ids.some((id, i) => !photos.has(id) || (photos.get(id).bounds && i !== ROUNDS - 1)))) {
    return error('photos_unavailable', 409);
  }
  const attempt = {
    ...options, token: crypto.randomUUID(), share_id: crypto.randomUUID(), ids, rounds: [], hint_cost: 0,
    opponent_score: invitation ? score(invitation.rounds)
      : Number.isInteger(body.legacy?.score) && body.legacy.score >= 0 && body.legacy.score <= MAX_POINTS * ROUNDS ? body.legacy.score : null,
  };
  await env.DB.prepare(`INSERT INTO challenge_attempts (token, share_id, photo_ids, opponent_score, game_options, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(attempt.token, attempt.share_id, JSON.stringify(ids), attempt.opponent_score,
    JSON.stringify(options), Date.now(), NEVER).run();
  return json({ token: attempt.token, ...attemptState(attempt) }, 201);
}

function isGuess(point) {
  return point !== null && Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90
    && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}

async function submitGuess(request, db, attempt) {
  const body = await requestBody(request);
  const number = body?.number;
  if (!Number.isInteger(number) || number < 1 || number > ROUNDS || !(body.guess === null || isGuess(body.guess))) {
    return error('invalid_request', 400);
  }
  const index = number - 1;
  const photo = photos.get(attempt.ids[index]);
  const guess = photo && body.guess ? { lat: body.guess.lat, lon: body.guess.lon } : null;
  const distance = guess ? photo.bounds ? distanceToSquare(guess, photo.bounds) : distanceMetres(guess, photo) : null;
  const max = photo?.bounds && distance > 0 ? MAX_POINTS - 1 : MAX_POINTS;
  for (let tries = 0; tries < 3; tries++) {
    if (index > attempt.rounds.length) return error('round_out_of_order', 409);
    if (index < attempt.rounds.length) return currentResult(db, attempt);
    const hintCost = attempt.hint_cost;
    const pts = Math.max(0, Math.min(max, pointsFor(distance)) - hintCost);
    const reason = body.reason === 'time' && attempt.settings.timer ? 'time' : guess ? '' : 'photo';
    const round = { guess, d: distance == null ? null : Math.round(distance), pts, reason, hintCost };
    const rounds = [...attempt.rounds, round];
    // Une validation concurrente ou un joker à l’instant du clic ne peut pas écraser le résultat.
    const result = await db.prepare(`UPDATE challenge_attempts SET rounds = ?, hint_cost = 0, hint_region = NULL
      WHERE token = ? AND expires_at > ? AND json_array_length(rounds) = ? AND hint_cost = ?`)
      .bind(JSON.stringify(rounds), attempt.token, Date.now(), index, hintCost).run();
    if (result.meta.changes) return currentResult(db, { ...attempt, rounds, hint_cost: 0, hint_region: null });
    attempt = await findAttempt(db, attempt.token);
    if (!attempt) return error('not_found', 404);
  }
  return error('round_out_of_order', 409);
}

async function handle(request, env) {
  const { pathname, searchParams } = new URL(request.url);
  const { method } = request;
  if (pathname === '/play/challenge-config.mjs') {
    return new Response("export const verifiedChallenges = true; export const challengeApi = '/api/challenges';", {
      headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  if (pathname === BASE && method === 'POST') return startAttempt(request, env);
  if (pathname === BASE + '/lobby' && method === 'GET') return json(lobby());
  const revealed = method === 'GET' && pathname.match(REVEALED_PHOTO);
  if (revealed) return loadRevealedPhoto(env.IMAGES, revealed[1], revealed[2]);
  const viewingAttempt = method === 'GET' && [BASE + '/current', BASE + '/current/photo'].includes(pathname);
  const guessing = method === 'POST' && pathname === BASE + '/current/guess';
  const hint = method === 'POST' && pathname === BASE + '/current/hint';
  if (viewingAttempt || guessing || hint) {
    const authorization = request.headers.get('Authorization');
    const token = authorization?.startsWith('Bearer ') && authorization.slice(7);
    if (!token || !ID.test(token)) return error('not_found', 404);
    const attempt = await findAttempt(env.DB, token);
    if (!attempt) return error('not_found', 404);
    if (guessing) return submitGuess(request, env.DB, attempt);
    if (hint) return unlockHint(request, env, attempt);
    if (pathname.endsWith('/photo')) return loadCurrentPhoto(env.IMAGES, attempt, searchParams);
    return currentResult(env.DB, attempt);
  }
  const invitationId = pathname.startsWith(BASE + '/') && pathname.slice(BASE.length + 1);
  if (method === 'GET' && ID.test(invitationId)) {
    const invitation = await findInvitation(env.DB, invitationId);
    return invitation ? json({ score: score(invitation.rounds) }) : error('not_found', 404);
  }
  if (pathname.startsWith('/api/')) return error('not_found', 404);
  return env.ASSETS ? env.ASSETS.fetch(request) : error('not_found', 404);
}

export default {
  async scheduled({ scheduledTime }, env) {
    await env.DB.prepare('DELETE FROM challenge_attempts WHERE expires_at <= ?').bind(scheduledTime).run();
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const crossOrigin = url.pathname.startsWith(BASE) && origin && origin !== url.origin;
    if (crossOrigin && origin !== env.CLIENT_ORIGIN && origin !== env.PUBLIC_SITE_ORIGIN) {
      return error('origin_not_allowed', 403);
    }
    let response;
    try {
      response = crossOrigin && request.method === 'OPTIONS'
        ? new Response(null, { status: 204 }) : await handle(request, env);
    } catch { response = error('unavailable', 503); }
    if (!crossOrigin) return response;
    const headers = new Headers(response.headers);
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    headers.set('Access-Control-Expose-Headers', 'X-Parisdle-Hint-Cost, X-Parisdle-Hint-Region');
    headers.append('Vary', 'Origin');
    return new Response(response.body, { status: response.status, headers });
  },
};
