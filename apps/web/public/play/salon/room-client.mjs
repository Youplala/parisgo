/* Liaison avec un salon : entrée, photo de la manche et connexion permanente. */
import { challengeApi } from '../challenge-config.mjs';

const roomsApi = new URL('rooms', new URL(challengeApi, location.href)).href;
const SEAT = 'parisdle-salon';
const NAME = 'parisdle-pseudo';
/** Fermetures définitives décidées par le serveur : inutile de se reconnecter. */
export const CLOSED = { 4403: 'kicked', 4404: 'gone', 4409: 'replaced' };
const PING = 25_000;
const SILENCE = 8000;

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* Stockage bloqué : la place ne survivra pas à un rechargement. */ }
}

export const savedName = () => (typeof read(NAME) === 'string' ? read(NAME) : '');
export function savedSeat() {
  const seat = read(SEAT);
  return typeof seat?.code === 'string' && typeof seat.token === 'string' ? seat : null;
}
export const forgetSeat = () => write(SEAT, null);

export async function enter(name, code) {
  const response = await fetch(roomsApi + (code ? `/${code}/players` : ''), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }), signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error('Salon indisponible'), { reason: data.error });
  write(NAME, name);
  write(SEAT, data);
  return data;
}

export async function roundPhoto({ code, token }, round, signal) {
  const response = await fetch(`${roomsApi}/${code}/photo?round=${round}`, { headers: { Authorization: 'Bearer ' + token }, signal });
  if (!response.ok) throw new Error('Photo indisponible');
  return response.blob();
}

/** Garde la connexion ouverte et la rétablit seule après une coupure. */
export function connect({ code, token }, { onMessage, onLink, onClosed }) {
  let socket;
  let tries = 0;
  let retry;
  let silence;
  let stopped = false;

  function open() {
    clearTimeout(retry);
    if (stopped) return;
    const current = new WebSocket(roomsApi.replace(/^http/, 'ws') + `/${code}/socket`, ['parisdle', token]);
    socket = current;
    current.addEventListener('message', ({ data }) => {
      if (current !== socket) return;
      clearTimeout(silence);
      tries = 0;
      onLink(true);
      if (data !== 'pong') onMessage(JSON.parse(data));
    });
    current.addEventListener('close', ({ code: reason }) => {
      if (current !== socket || stopped) return;
      if (CLOSED[reason]) {
        stop();
        onClosed(CLOSED[reason]);
      } else lost();
    });
  }
  function lost() {
    clearTimeout(silence);
    onLink(false);
    clearTimeout(retry);
    retry = setTimeout(open, Math.min(8000, 400 * 2 ** tries++));
  }
  function ping() {
    if (socket?.readyState !== WebSocket.OPEN) return;
    socket.send('ping');
    clearTimeout(silence);
    // Un réseau coupé ne prévient pas : sans réponse, la connexion est refaite.
    silence = setTimeout(() => {
      const silent = socket;
      socket = null;
      silent.close();
      lost();
    }, SILENCE);
  }
  function wake() {
    if (document.hidden || stopped) return;
    if (socket?.readyState === WebSocket.OPEN) ping();
    else if (socket?.readyState !== WebSocket.CONNECTING) {
      tries = 0;
      open();
    }
  }
  const beat = setInterval(ping, PING);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  function stop() {
    stopped = true;
    clearInterval(beat);
    clearTimeout(retry);
    clearTimeout(silence);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('online', wake);
  }
  open();
  return {
    send(type, data) {
      if (socket?.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify({ type, ...data }));
      return true;
    },
    close() {
      stop();
      socket?.close();
    },
  };
}
