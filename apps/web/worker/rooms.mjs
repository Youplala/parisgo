import { cleanName, CODE_LENGTH, CODE_LETTERS, readCode } from '../public/play/salon/room-rules.mjs';
import { error, json, relayPhoto, requestBody } from './http.mjs';

export const ROOMS = '/api/rooms';
const STATUS = { invalid_request: 400, room_locked: 403, not_found: 404, room_full: 409, round_out_of_order: 409 };
const refuse = (code) => error(code, STATUS[code]);

function randomCode() {
  let code = '';
  // Les octets au-delà du dernier multiple fausseraient le tirage.
  const limit = 256 - (256 % CODE_LETTERS.length);
  while (code.length < CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
      if (byte < limit && code.length < CODE_LENGTH) code += CODE_LETTERS[byte % CODE_LETTERS.length];
    }
  }
  return code;
}

function roomFor(env, code) {
  // L’émulateur local ne connaît pas les juridictions : la production impose l’Union européenne.
  const rooms = env.ROOM_JURISDICTION ? env.ROOMS.jurisdiction(env.ROOM_JURISDICTION) : env.ROOMS;
  return rooms.get(rooms.idFromName(code));
}

/** Le même compteur limite les créations et les essais de codes d’une connexion. */
async function tooMany(request, env) {
  const { success } = await env.ROOM_ATTEMPTS.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'local' });
  return !success;
}

async function takeSeat(request, env, code) {
  const body = await requestBody(request);
  if (!cleanName(body?.name)) return refuse('invalid_request');
  if (await tooMany(request, env)) return error('too_many_attempts', 429);
  if (code) {
    const seat = await roomFor(env, code).join(body.name);
    return seat.error ? refuse(seat.error) : json({ code, ...seat }, 201);
  }
  for (let tries = 0; tries < 5; tries++) {
    const free = randomCode();
    const seat = await roomFor(env, free).create(free, body.name);
    if (seat) return json({ code: free, ...seat }, 201);
  }
  return error('unavailable', 503);
}

async function loadPhoto(request, env, code) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer /, '');
  const photo = await roomFor(env, code).currentPhoto(token, Number(new URL(request.url).searchParams.get('round')));
  return photo.error ? refuse(photo.error) : relayPhoto(env.IMAGES, photo.source);
}

export async function handleRooms(request, env) {
  const [, typed, action] = new URL(request.url).pathname.slice(ROOMS.length).split('/');
  const { method } = request;
  if (typed === undefined) return method === 'POST' ? takeSeat(request, env) : refuse('not_found');
  const code = readCode(typed);
  if (!code) return refuse('not_found');
  if (action === 'players' && method === 'POST') return takeSeat(request, env, code);
  if (action === 'photo' && method === 'GET') return loadPhoto(request, env, code);
  if (action === 'socket' && request.headers.get('Upgrade') === 'websocket') return roomFor(env, code).fetch(request);
  return refuse('not_found');
}
