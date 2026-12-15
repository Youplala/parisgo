import { DurableObject } from 'cloudflare:workers';
import { ROUNDS } from '../public/play/game-rules.mjs';
import { photos, roomIds } from './catalog.mjs';
import * as game from './room-game.mjs';

const OPEN = 1;
/** Codes de fermeture lus par la page pour savoir s’il faut se reconnecter. */
const CLOSED = { kicked: 4403, gone: 4404, replaced: 4409, flood: 4429 };
const FRAME_LENGTH = 1000;
const WINDOW = 10_000;
const LIMITS = { chat: 5, frames: 40 };
const FOREVER = Date.UTC(9999, 11, 31);

/** Un salon : ses joueurs, sa partie et sa discussion. Tout disparaît à la fermeture. */
export class Room extends DurableObject {
  recent = new Map();

  constructor(ctx, env) {
    super(ctx, env);
    this.room = ctx.storage.kv.get('room');
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async create(code, name) {
    if (this.room) return null;
    const now = Date.now();
    this.room = game.createRoom(code, null, now);
    const { player } = game.join(this.room, name, now);
    await this.save(now);
    return { id: player.id, token: player.token };
  }

  async join(name) {
    if (!this.room) return { error: 'not_found' };
    const result = await this.update((room, now) => game.join(room, name, now));
    return result.error ? { error: result.error } : { id: result.player.id, token: result.player.token };
  }

  player(token) {
    return token && this.room?.players.find((player) => player.token === token);
  }

  currentPhoto(token, round) {
    if (!this.player(token)) return { error: 'not_found' };
    if (this.room.phase !== 'guess' || round !== this.room.round + 1) return { error: 'round_out_of_order' };
    return { source: photos.get(this.room.ids[this.room.round]).before };
  }

  async fetch(request) {
    // Le jeton voyage dans l’en-tête des protocoles : il n’apparaît dans aucune adresse.
    const [protocol, token] = (request.headers.get('Sec-WebSocket-Protocol') ?? '').split(/, */);
    const [client, server] = Object.values(new WebSocketPair());
    const player = this.player(token);
    if (player) {
      for (const socket of this.ctx.getWebSockets(player.id)) socket.close(CLOSED.replaced, 'replaced');
      this.ctx.acceptWebSocket(server, [player.id]);
      await this.update(() => {});
      this.send(server, { type: 'chat', history: true, messages: this.room.chat });
    } else {
      server.accept();
      server.close(CLOSED.gone, 'gone');
    }
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': protocol } });
  }

  async webSocketMessage(socket, frame) {
    const [id] = this.ctx.getTags(socket);
    if (!this.room || typeof frame !== 'string' || frame.length > FRAME_LENGTH || this.tooFast(id, 'frames')) {
      return socket.close(CLOSED.flood, 'flood');
    }
    let message;
    try { message = JSON.parse(frame); } catch { return; }
    if (message?.type === 'chat' && this.tooFast(id, 'chat')) return this.send(socket, { type: 'slow_down' });
    await this.update((room, now) => {
      room.activeAt = now;
      switch (message?.type) {
        case 'chat': return game.chat(room, id, message.text, now);
        case 'guess': return game.guess(room, id, message, photos, now);
        case 'next': return game.next(room, id, now);
        case 'settings': return game.configure(room, id, message.settings);
        case 'lobby': return game.backToLobby(room, id);
        case 'lock': return game.setLocked(room, id, message.locked);
        case 'leave': return game.leave(room, id, now);
        case 'start': return this.start(id, now);
        case 'kick':
          if (game.kick(room, id, message.player, now)) this.dismiss(message.player, CLOSED.kicked, 'kicked');
          return undefined;
        default: return undefined;
      }
    });
    if (message?.type === 'leave') socket.close(1000, 'left');
  }

  start(id, now) {
    if (!game.canStart(this.room, id)) return;
    const ids = roomIds(this.room.settings, this.room.seen);
    if (ids.length === ROUNDS) game.start(this.room, ids, now);
  }

  async webSocketClose(socket, code) {
    // 1006 signale une coupure : il n’y a plus personne à qui répondre.
    if (code !== 1006) socket.close();
    if (this.room) await this.update(() => {}, socket);
  }

  webSocketError(socket) {
    return this.webSocketClose(socket, 1006);
  }

  async alarm() {
    if (this.room) await this.update(() => {});
  }

  /** Toute modification passe ici : présences, effets du temps, enregistrement, puis diffusion. */
  async update(change, closing) {
    const { room } = this;
    const now = Date.now();
    const [before, sequence] = [game.stage(room), room.sequence];
    const result = change(room, now);
    const connected = this.ctx.getWebSockets().filter((socket) => socket !== closing && socket.readyState === OPEN);
    game.setPresence(room, new Set(connected.map((socket) => this.ctx.getTags(socket)[0])), now);
    if (game.tick(room, now)) return this.close();
    await this.save(now);
    const messages = room.chat.filter(({ id }) => id >= sequence);
    for (const socket of connected) {
      const [id] = this.ctx.getTags(socket);
      if (!room.players.some((player) => player.id === id)) continue;
      if (messages.length) this.send(socket, { type: 'chat', messages });
      this.send(socket, game.view(room, id, photos, now));
    }
    if (game.stage(room) !== before && ((room.phase === 'guess' && room.round === 0) || room.phase === 'reveal')) {
      this.ctx.waitUntil(this.count(now));
    }
    return result;
  }

  async save(now) {
    this.ctx.storage.kv.put('room', this.room);
    const [planned, wanted] = [await this.ctx.storage.getAlarm(), game.nextAlarm(this.room, now)];
    // Un réveil en avance recalcule la suite ; seul un réveil trop tardif doit être déplacé.
    if (planned === null || wanted < planned) await this.ctx.storage.setAlarm(wanted);
  }

  /** Compte la partie de chaque joueur avec les autres. Une panne de la base n’arrête pas le salon. */
  async count(now) {
    const insert = this.env.DB.prepare(`INSERT INTO challenge_attempts (token, share_id, photo_ids, rounds, game_options, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (token) DO UPDATE SET rounds = excluded.rounds`);
    const rows = game.attempts(this.room).map(({ token, share, ids, rounds, options }) => insert
      .bind(token, share, JSON.stringify(ids), JSON.stringify(rounds), JSON.stringify(options), now, FOREVER));
    if (rows.length) await this.env.DB.batch(rows).catch(() => {});
  }

  tooFast(id, kind) {
    const now = Date.now();
    const key = kind + id;
    const times = (this.recent.get(key) ?? []).filter((time) => now - time < WINDOW);
    this.recent.set(key, [...times, now].slice(-LIMITS[kind]));
    return times.length >= LIMITS[kind];
  }

  send(socket, message) {
    try { socket.send(JSON.stringify(message)); } catch { /* La fermeture sera signalée à part. */ }
  }

  dismiss(id, code, reason) {
    for (const socket of this.ctx.getWebSockets(id)) socket.close(code, reason);
  }

  async close() {
    for (const socket of this.ctx.getWebSockets()) socket.close(CLOSED.gone, 'gone');
    this.room = undefined;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}
