const API = '/api/challenges';
export const INVITE_PARAM = 'defi-verifie';

export function verifiedChallengeUrl(invite = '') {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set(INVITE_PARAM, invite);
  return url.href;
}

export function savedAttempt(invite) {
  try { return sessionStorage.getItem('parisdle-defi:' + (invite ?? '')); } catch { return null; }
}

export function rememberAttempt(invite, token) {
  const key = 'parisdle-defi:' + (invite ?? '');
  try {
    if (token) sessionStorage.setItem(key, token);
    else sessionStorage.removeItem(key);
  } catch { /* Stockage bloqué par le navigateur. */ }
}

async function request(path, { body, token } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(API + path, {
    method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Object.assign(new Error('Défi indisponible'), { status: response.status });
  return response.json();
}

export const inspectInvite = (id) => request('/' + encodeURIComponent(id));
export const createAttempt = (invite) => request('', { body: { invite } });
export const resumeAttempt = (token) => request('/current', { token });
export const sendGuess = (token, number, guess) => request('/current/guess', { token, body: { number, guess } });

export async function fetchRoundPhoto(token, number, signal) {
  const response = await fetch(API + '/current/photo?round=' + number, {
    headers: { Authorization: 'Bearer ' + token }, signal,
  });
  if (!response.ok) throw new Error('Photo indisponible');
  return response.blob();
}
