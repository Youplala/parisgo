/* Déroulé d’un salon, sans réseau ni stockage : chaque fonction modifie l’état reçu. */
import { distanceMetres, ROUNDS } from '../public/play/game-rules.mjs';
import { cleanMessage, cleanName, MAX_PLAYERS, roomSettings } from '../public/play/salon/room-rules.mjs';
import { pointsFor } from '../public/play/scoring.mjs';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
export const REVEAL = 30 * SECOND;
/** Temps laissé aux réponses encore en route quand le chrono tombe à zéro. */
export const LATE = 1500;
/** Une coupure plus courte ne fait pas avancer la manche sans le joueur. */
export const ABSENT = 15 * SECOND;
export const HOST_ABSENT = 30 * SECOND;
/** Dans un salon plein, une place abandonnée est rendue après ce délai. */
export const SEAT_ABSENT = MINUTE;
export const EMPTY = 10 * MINUTE;
export const IDLE = 120 * MINUTE;
const CHAT_KEPT = 60;
const SEEN_KEPT = 100;

const find = (room, id) => room.players.find((player) => player.id === id);
const isHost = (room, id) => room.host === id;
const total = (player) => player.rounds.reduce((sum, round) => sum + round.pts, 0);
const missed = (reason) => ({ guess: null, d: null, pts: 0, reason, hintCost: 0 });

export const stage = (room) => [room.game, room.phase, room.round].join(':');

export function createRoom(code, settings, now) {
  return {
    code, phase: 'lobby', locked: false, host: null, settings: roomSettings(settings),
    game: null, ids: [], seen: [], round: 0, endsAt: null, players: [], chat: [], sequence: 1, activeAt: now,
  };
}

function say(room, now, text, player) {
  room.chat.push({ id: room.sequence++, at: now, text, ...(player ? { name: player.name, color: player.color, from: player.id } : {}) });
  if (room.chat.length > CHAT_KEPT) room.chat = room.chat.slice(-CHAT_KEPT);
}

function uniqueName(room, name) {
  const taken = new Set(room.players.map((player) => player.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`.toLowerCase())) return `${name} ${n}`;
}

function removePlayer(room, id) {
  room.players = room.players.filter((player) => player.id !== id);
  if (isHost(room, id)) room.host = (room.players.find((player) => player.online) ?? room.players[0])?.id ?? null;
}

export function join(room, value, now) {
  const name = cleanName(value);
  if (!name) return { error: 'invalid_request' };
  if (room.locked) return { error: 'room_locked' };
  if (room.players.length >= MAX_PLAYERS) {
    const left = room.players.filter((player) => !player.online && now - player.leftAt >= SEAT_ABSENT)
      .sort((a, b) => a.leftAt - b.leftAt)[0];
    if (!left) return { error: 'room_full' };
    removePlayer(room, left.id);
  }
  const used = new Set(room.players.map((player) => player.color));
  const playing = room.phase === 'guess' || room.phase === 'reveal';
  const missedRounds = { lobby: 0, guess: room.round, reveal: room.round + 1, end: ROUNDS }[room.phase];
  const player = {
    id: crypto.randomUUID().slice(0, 8), token: crypto.randomUUID(), name: uniqueName(room, name),
    color: Array.from({ length: MAX_PLAYERS }, (_, color) => color).find((color) => !used.has(color)),
    online: false, leftAt: now, attempt: playing ? newAttempt() : null,
    rounds: Array.from({ length: missedRounds }, () => missed('absent')),
  };
  room.players.push(player);
  room.host ??= player.id;
  room.activeAt = now;
  say(room, now, `${player.name} a rejoint le salon`);
  return { player };
}

const newAttempt = () => ({ token: crypto.randomUUID(), share: crypto.randomUUID() });

/** Met à jour les présences d’après les connexions réellement ouvertes. */
export function setPresence(room, connected, now) {
  for (const player of room.players) {
    const online = connected.has(player.id);
    if (player.online && !online) player.leftAt = now;
    player.online = online;
  }
}

export function leave(room, id, now) {
  const player = find(room, id);
  if (!player) return;
  removePlayer(room, id);
  say(room, now, `${player.name} a quitté le salon`);
}

/** Exclure quelqu’un ferme aussi la porte : sans cela, il reviendrait avec le même code. */
export function kick(room, host, id, now) {
  const player = find(room, id);
  if (!isHost(room, host) || host === id || !player) return false;
  removePlayer(room, id);
  room.locked = true;
  say(room, now, `${player.name} a été exclu du salon`);
  return true;
}

export function setLocked(room, host, locked) {
  if (isHost(room, host)) room.locked = locked === true;
}

export function configure(room, host, settings) {
  if (isHost(room, host) && room.phase === 'lobby') room.settings = roomSettings(settings);
}

export const canStart = (room, host) => isHost(room, host) && (room.phase === 'lobby' || room.phase === 'end');

export function start(room, ids, now) {
  room.game = crypto.randomUUID();
  room.ids = ids;
  room.seen = [...ids, ...room.seen].slice(0, SEEN_KEPT);
  for (const player of room.players) {
    player.rounds = [];
    player.attempt = newAttempt();
  }
  openRound(room, 0, now);
}

function openRound(room, round, now) {
  room.phase = 'guess';
  room.round = round;
  room.endsAt = now + room.settings.timer * SECOND;
}

export function backToLobby(room, host) {
  if (!isHost(room, host) || room.phase !== 'end') return;
  room.phase = 'lobby';
  for (const player of room.players) player.rounds = [];
}

const isPoint = (point) => Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90
  && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;

export function guess(room, id, { round, point }, photos, now) {
  const player = find(room, id);
  if (!player || room.phase !== 'guess' || round !== room.round + 1 || player.rounds.length !== room.round
    || now > room.endsAt + LATE || !isPoint(point)) return;
  const place = { lat: point.lat, lon: point.lon };
  const distance = distanceMetres(place, photos.get(room.ids[room.round]));
  player.rounds.push({ guess: place, d: Math.round(distance), pts: pointsFor(distance), reason: '', hintCost: 0 });
}

const hasPlayed = (room, player) => player.rounds.length > room.round;
const awaited = (room, now) => room.players.filter((player) => !hasPlayed(room, player)
  && (player.online || now - player.leftAt < ABSENT));

function reveal(room, now) {
  for (const player of room.players) {
    if (!hasPlayed(room, player)) player.rounds.push(missed(player.online ? 'time' : 'absent'));
  }
  room.phase = 'reveal';
  room.endsAt = now + REVEAL;
}

function advance(room, now) {
  if (room.round + 1 < ROUNDS) return openRound(room, room.round + 1, now);
  room.phase = 'end';
  room.endsAt = null;
}

export function next(room, host, now) {
  if (isHost(room, host) && room.phase === 'reveal') advance(room, now);
}

export function chat(room, id, value, now) {
  const player = find(room, id);
  const text = cleanMessage(value);
  if (player && text) say(room, now, text, player);
}

const emptySince = (room) => room.players.some((player) => player.online) ? null
  : Math.max(room.activeAt, ...room.players.map((player) => player.leftAt));

/** Applique ce que le temps a changé. Renvoie `true` quand le salon doit fermer. */
export function tick(room, now) {
  const empty = emptySince(room);
  if (!room.players.length || now >= room.activeAt + IDLE || (empty !== null && now >= empty + EMPTY)) return true;
  const host = find(room, room.host);
  if (!host?.online && now - (host?.leftAt ?? 0) >= HOST_ABSENT) {
    const heir = room.players.find((player) => player.online);
    if (heir) {
      room.host = heir.id;
      say(room, now, `${heir.name} anime maintenant le salon`);
    }
  }
  if (room.phase === 'guess' && (now >= room.endsAt + LATE || !awaited(room, now).length)) reveal(room, now);
  // Sans personne devant l’écran, la partie attend le retour d’un joueur.
  else if (room.phase === 'reveal' && empty === null && now >= room.endsAt) advance(room, now);
  return false;
}

export function nextAlarm(room, now) {
  const empty = emptySince(room);
  const host = find(room, room.host);
  const times = [room.activeAt + IDLE];
  if (empty !== null) times.push(empty + EMPTY);
  else if (host && !host.online) times.push(host.leftAt + HOST_ABSENT);
  if (room.phase === 'guess') {
    times.push(room.endsAt + LATE, ...awaited(room, now).filter((player) => !player.online).map((player) => player.leftAt + ABSENT));
  } else if (room.phase === 'reveal' && empty === null) times.push(room.endsAt);
  return Math.max(now, Math.min(...times));
}

function revealed(room, round, photos) {
  return {
    photo: photos.get(room.ids[round]),
    guesses: room.players.map(({ id, rounds }) => ({ player: id, guess: rounds[round].guess, d: rounds[round].d, pts: rounds[round].pts })),
  };
}

/** Ce qu’un joueur a le droit de voir : jamais le lieu ni les repères des autres avant la révélation. */
export function view(room, id, photos, now) {
  const shown = room.phase === 'guess' ? room.round : room.phase === 'lobby' ? 0 : room.round + 1;
  const state = {
    type: 'state', code: room.code, you: id, host: room.host, locked: room.locked, settings: room.settings,
    phase: room.phase, game: room.game, round: room.round + 1, rounds: ROUNDS,
    endsIn: room.endsAt === null || room.phase === 'lobby' ? null : Math.max(0, room.endsAt - now),
    players: room.players.map((player) => ({
      id: player.id, name: player.name, color: player.color, online: player.online,
      total: total({ rounds: player.rounds.slice(0, shown) }),
      played: room.phase === 'guess' && hasPlayed(room, player),
    })),
  };
  if (room.phase === 'guess') state.guess = find(room, id)?.rounds[room.round]?.guess ?? null;
  if (room.phase === 'reveal') state.reveal = revealed(room, room.round, photos);
  if (room.phase === 'end') state.recap = room.ids.map((_, round) => revealed(room, round, photos));
  return state;
}

/** Les parties à compter. Ni pseudo ni code : seulement les repères et les scores. */
export function attempts(room) {
  const options = { kind: 'room', date: '', settings: { ...room.settings, modes: {} }, game: room.game };
  return room.players
    .filter(({ attempt, rounds }) => attempt && !(rounds.length && rounds.every(({ reason }) => reason === 'absent')))
    .map(({ attempt, rounds }) => ({ ...attempt, ids: room.ids, rounds, options }));
}
