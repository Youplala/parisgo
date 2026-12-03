import { challengeApi } from './challenge-config.mjs';
import { playUrl } from './daily-urls.mjs';

export const INVITE_PARAM = 'defi-verifie';
const memory = new Map();
const keyFor = (key) => 'parisdle-partie:' + key;

export function verifiedChallengeUrl(invite = '') {
  const url = new URL(playUrl);
  url.searchParams.set(INVITE_PARAM, invite);
  return url.href;
}

export function savedAttempt(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(keyFor(key)));
    if (typeof saved?.token === 'string') return saved;
  } catch { /* Stockage bloqué ou illisible. */ }
  if (memory.has(key)) return memory.get(key);
  if (key === 'free' || key.startsWith('invite:')) {
    try {
      const token = sessionStorage.getItem('parisdle-defi:' + (key === 'free' ? '' : key.slice(7)));
      if (token) return { token };
    } catch { /* Ancienne prévisualisation locale. */ }
  }
  return null;
}

export function rememberAttempt(key, state) {
  memory.set(key, state);
  try {
    if (state) localStorage.setItem(keyFor(key), JSON.stringify(state));
    else {
      localStorage.removeItem(keyFor(key));
      if (key === 'free' || key.startsWith('invite:')) sessionStorage.removeItem('parisdle-defi:' + (key === 'free' ? '' : key.slice(7)));
    }
  } catch { /* Stockage bloqué par le navigateur. */ }
}

async function request(path, { body, token, signal } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(challengeApi + path, {
    method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body), signal: signal ?? AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Object.assign(new Error('Défi indisponible'), { status: response.status });
  return response;
}

const json = async (path, params) => (await request(path, params)).json();
export const loadLobby = () => json('/lobby');
export const inspectInvite = (id) => json('/' + encodeURIComponent(id));
export const createAttempt = (body) => json('', { body });
export const resumeAttempt = (token) => json('/current', { token });
export const sendGuess = (token, number, guess, reason) => json('/current/guess', { token, body: { number, guess, reason } });

export async function fetchRoundPhoto(token, number, signal) {
  return (await request('/current/photo?round=' + number, { token, signal })).blob();
}

export async function fetchRoundHint(token, number, cost, region, signal) {
  const response = await request('/current/hint', { token, body: { number, cost, region }, signal });
  return {
    image: await response.blob(),
    cost: Number(response.headers.get('X-Parisdle-Hint-Cost')),
    region: JSON.parse(response.headers.get('X-Parisdle-Hint-Region')),
  };
}
