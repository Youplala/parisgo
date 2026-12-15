/* Salons privés de Parisdle. Le serveur tient le chrono, les réponses et les scores :
   cette page n’affiche que ce qu’il envoie. */
import { bindCompare, wiggleCompare } from '../../assets/compare.mjs?v=zoom';
import { track } from '../../assets/clicks.mjs';
import { arrondissementNumber } from '../game-rules.mjs';
import { challengeApi } from '../challenge-config.mjs';
import { createParisMap, mapTheme, PARIS, paintParisMap } from '../paris-map.mjs';
import { connect, enter, forgetSeat, roundPhoto, savedName, savedSeat } from './room-client.mjs?v=1';
import { cleanMessage, cleanName, CODE_LENGTH, LIGHT_COLORS, MAX_PLAYERS, PLAYER_COLORS, readCode } from './room-rules.mjs?v=1';

const $ = (id) => document.getElementById(id);
const body = document.body;
const chatSheet = matchMedia('(max-width: 900px), (max-height: 520px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const integer = new Intl.NumberFormat('fr-FR');
const kilometres = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const points = (value) => `${integer.format(value)} point${value > 1 ? 's' : ''}`;
const distance = (d) => d == null ? 'pas de repère' : d < 1000 ? `${d} m` : `${kilometres.format(d / 1000)} km`;
/** « Rue Duranton, 75015 Paris » devient « Rue Duranton, 15e ». */
function placeName(place) {
  const number = arrondissementNumber(place);
  if (!number) return place;
  // Vingt-neuf photos n’ont que leur code postal : « 75017 Paris » devient « Paris 17e ».
  const street = place.replace(/,?\s*75\d{3}\b.*$/, '');
  return `${street ? street + ',' : 'Paris'} ${number === 1 ? '1er' : number + 'e'}`;
}
const STAMPS = [[50, 5, 'Dans le mille'], [3000, 4, 'Bien vu'], [1750, 3, 'Pas loin'], [750, 2, 'Dans le coin'], [0, 1, 'Perdu']];
const stampFor = ({ d, pts }) => STAMPS.find(([limit, level]) => (level === 5 ? d <= limit : pts >= limit));
const names = (list) => new Intl.ListFormat('fr-FR').format(list);
const photoUrl = (path, width) => 'https://i0.wp.com/' + path.replace(/^observatoire-photo\.paris\/uploads\//, 'opppp.cartes.xyz/uploads/') + '?ssl=1&w=' + width;
const backupUrl = (photo, side) => `${challengeApi}/photos/${photo.id}/${side}`;
/** Si WordPress.com refuse une photo, le serveur du jeu la fournit à sa place, une seule fois. */
function showPhoto(img, photo, side, width) {
  img.dataset.backup = backupUrl(photo, side);
  img.src = photoUrl(photo[side], width);
  return img;
}
document.addEventListener('error', (event) => {
  const { target } = event;
  const backup = target.dataset?.backup;
  if (!backup) return;
  event.stopPropagation();
  delete target.dataset.backup;
  target.src = backup;
}, true);

function el(tag, { className, text, style, ...props } = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  for (const [name, value] of Object.entries(style ?? {})) node.style.setProperty(name, value);
  node.append(...children.filter((child) => child != null));
  return node;
}

function setText(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

/** Fait monter un score. La valeur finale est écrite d’emblée si les animations sont réduites. */
function countUp(node, from, to, { delay = 0, duration = 700, prefix = '' } = {}) {
  const write = (value) => { node.textContent = prefix + integer.format(value); };
  if (reducedMotion || from === to) return write(to);
  write(from);
  const start = performance.now() + delay;
  const step = (now) => {
    if (!node.isConnected) return;
    const progress = Math.min(1, Math.max(0, (now - start) / duration));
    write(Math.round(from + (to - from) * (1 - (1 - progress) ** 3)));
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

let seat = null;
let connection = null;
let room = null;
let shownStage = '';
let deadline = null;
const me = () => room.players.find(({ id }) => id === room.you);
const hosting = () => room.host === room.you;
const hostName = () => room.players.find(({ id }) => id === room.host)?.name ?? '';
const byTotal = () => [...room.players].sort((a, b) => b.total - a.total);
const initial = (name) => [...name][0].toUpperCase();

// ---------- Entrée ----------
const REFUSED = {
  not_found: 'Aucun salon ouvert avec ce code. Vérifiez les cinq lettres.',
  room_full: 'Ce salon est complet.',
  room_locked: 'Ce salon n’accepte plus de nouveaux joueurs.',
  too_many_attempts: 'Trop d’essais. Patientez une minute avant de recommencer.',
};
const LEFT = {
  kicked: 'Vous avez été exclu de ce salon.',
  gone: 'Ce salon est fermé, ou votre place a été libérée. Essayez d’y revenir avec son code.',
};

function notice(text) {
  $('door-notice').textContent = text ?? '';
  $('door-notice').hidden = !text;
}

function showDoor(text) {
  connection?.close();
  connection = seat = room = null;
  shownStage = shownSeats = shownRecap = '';
  deadline = null;
  setState('door');
  fillSlides();
  notice(text);
  const invited = readCode(location.hash);
  $('name').value ||= savedName();
  $('code').value = invited ?? '';
  // Un lien d’invitation ne demande qu’un pseudo.
  $('door-form').classList.toggle('invited', !!invited);
  $('door-title').textContent = invited ? `Rejoignez le salon ${invited}` : 'Ouvrez un salon privé';
  $('create').textContent = invited ? 'Entrer dans le salon' : 'Créer un salon';
  $('create-instead').hidden = !invited;
}

async function takeSeat(code) {
  const name = cleanName($('name').value);
  if (!name) {
    notice('Choisissez un pseudo pour que vos amis vous reconnaissent.');
    $('name').focus();
    return;
  }
  notice();
  for (const id of ['create', 'join']) $(id).disabled = true;
  try {
    const taken = await enter(name, code);
    if (!code) track('Salon créé');
    start(taken);
  } catch (error) {
    notice(REFUSED[error.reason] ?? 'Les salons ne répondent pas. Réessayez dans un instant.');
  } finally {
    for (const id of ['create', 'join']) $(id).disabled = false;
  }
}

$('door-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (document.activeElement === $('code')) joinTyped();
  else takeSeat(readCode(location.hash));
});
function joinTyped() {
  const code = readCode($('code').value);
  if (code) takeSeat(code);
  else {
    notice('Un code compte cinq lettres, sans I, L ni O.');
    $('code').focus();
  }
}
$('join').addEventListener('click', joinTyped);
$('create-instead').addEventListener('click', () => {
  history.replaceState(null, '', location.pathname);
  showDoor();
  $('name').focus();
});

function start(taken) {
  seat = taken;
  history.replaceState(null, '', '#' + seat.code);
  $('messages').replaceChildren();
  lastMessage = 0;
  connection = connect(seat, {
    onMessage: receive,
    onLink: (linked) => {
      // Un repère envoyé pendant la coupure a pu se perdre : il doit pouvoir repartir.
      if (!linked) sentRound = '';
      $('link-status').hidden = linked || !room;
      if (!linked && !room) setText('joining-text', 'Le salon ne répond pas, nouvel essai en cours…');
    },
    onClosed: (reason) => {
      $('link-status').hidden = true;
      if (reason === 'replaced') {
        const kept = seat;
        showDoor();
        notice('Ce salon est ouvert dans un autre onglet.');
        $('door-notice').append(' ', el('button', {
          className: 'text-button', type: 'button', text: 'Reprendre ici', onclick: () => { notice(); start(kept); },
        }));
        return;
      }
      const { code } = seat;
      forgetSeat();
      history.replaceState(null, '', location.pathname);
      showDoor(LEFT[reason]);
      if (reason === 'gone') $('code').value = code;
    },
  });
}

let leaving = null;
/** En pleine partie, un second appui confirme : quitter fait perdre sa place. */
$('leave').addEventListener('click', () => {
  const playing = room?.phase === 'guess' || room?.phase === 'reveal';
  if (playing && !leaving) {
    leaving = setTimeout(stay, 4000);
    $('leave').classList.add('asked');
    $('leave').textContent = 'Confirmer';
    $('leave').setAttribute('aria-label', 'Confirmer : quitter la partie en cours');
    return;
  }
  stay();
  connection.send('leave');
  forgetSeat();
  history.replaceState(null, '', location.pathname);
  showDoor();
});
function stay() {
  clearTimeout(leaving);
  leaving = null;
  $('leave').classList.remove('asked');
  $('leave').textContent = 'Quitter';
  $('leave').removeAttribute('aria-label');
}
$('joining-cancel').addEventListener('click', () => showDoor());
window.addEventListener('hashchange', () => {
  const code = readCode(location.hash);
  if (code && code !== seat?.code) showDoor();
});

// ---------- Diapositives d’ambiance ----------
let slides = null;
/** Les mêmes photos que la page d’accueil : elles ne sont jamais à deviner. */
async function fillSlides() {
  if (slides || chatSheet.matches) return;
  slides = [];
  try {
    const { pairs } = await (await fetch(new URL('../../assets/data/vitrine.json', import.meta.url))).json();
    slides = pairs.map((pair) => [Math.random(), pair]).sort(([a], [b]) => a - b).slice(0, 3).map(([, pair]) => pair);
  } catch { return; }
  for (const figure of document.querySelectorAll('.slides')) {
    figure.replaceChildren(...slides.map((pair) => el('div', { className: 'slide' },
      showPhoto(el('img', { alt: '', decoding: 'async', draggable: false }), pair, 'before', 600), el('span', { text: pair.place }))),
    el('figcaption', { text: 'Paris en 1970, Bibliothèque historique de la Ville de Paris' }));
  }
}

// ---------- État ----------
function setState(state) {
  body.dataset.state = state;
  if (state === 'door') setChat(false);
  stay();
  $('room-label').textContent = state === 'door' ? '' : `Salon ${seat.code}`;
  $('room-main').scrollTop = 0;
  window.scrollTo(0, 0);
}

function receive(message) {
  if (message.type === 'chat') return message.messages.forEach((entry) => addMessage(entry, message.history));
  if (message.type === 'slow_down') {
    $('chat-status').textContent = 'Doucement : attendez quelques secondes avant d’écrire à nouveau.';
    return;
  }
  if (message.type !== 'state') return;
  room = message;
  const previous = deadline;
  deadline = room.endsIn === null ? null : performance.now() + room.endsIn;
  const stage = [room.phase, room.game, room.round].join(':');
  const entering = stage !== shownStage;
  shownStage = stage;
  if (entering) setState(room.phase === 'lobby' ? 'waiting' : room.phase);
  renderSeats(entering && room.phase === 'reveal');
  if (room.phase === 'lobby') renderWaiting();
  if (room.phase === 'guess' && entering) openRound();
  if (room.phase === 'reveal' && entering) openReveal();
  if (room.phase === 'end') renderFinal(entering);
  if (room.phase === 'guess' && room.guess && !guess) placeGuess(room.guess);
  renderMarks();
  if (entering || Math.abs(deadline - previous) > 400) renderTimeBar();
  renderClock();
}

const tint = (color) => ({ '--player': PLAYER_COLORS[color], '--on-player': LIGHT_COLORS.has(color) ? 'var(--ink)' : '#fff' });
const chip = (player) => el('span', { className: 'chip', ariaHidden: 'true', text: initial(player.name), style: tint(player.color) });

let shownSeats = '';
function renderSeats(revealing = false) {
  // Un message de la discussion renvoie aussi l’état : ne rien reconstruire s’il n’a pas changé.
  const seats = JSON.stringify([room.phase, room.round, room.host, room.locked, room.players, room.reveal?.guesses, confirming]);
  if (seats === shownSeats) return;
  shownSeats = seats;
  const playing = room.phase === 'guess';
  const scored = room.phase !== 'lobby';
  const round = room.reveal && new Map(room.reveal.guesses.map((entry) => [entry.player, entry]));
  const players = scored ? byTotal() : room.players;
  const list = $('seats');
  const before = new Map([...list.children].map((item) => [item.dataset.player, [item.offsetLeft, item.offsetTop]]));
  $('players-title').textContent = scored ? 'Classement' : 'Joueurs';
  $('players-count').textContent = scored ? '' : `${room.players.length} sur ${MAX_PLAYERS}`;
  list.classList.toggle('many', players.length > 4);
  list.replaceChildren(...players.map((player) => {
    const result = round?.get(player.id);
    const details = !player.online ? 'déconnecté'
      : playing ? (player.played ? 'a joué' : 'cherche…')
        : result ? distance(result.d)
          : player.id === room.host ? 'anime le salon' : '';
    const own = player.id === room.you;
    const item = el('li', { className: ['seat', own ? 'own' : '', player.online ? '' : 'away', player.played ? 'played' : ''].filter(Boolean).join(' ') },
      chip(player),
      el('span', { className: 'seat-name' }, el('b', { text: player.name }), own ? el('small', { text: ' vous' }) : null,
        el('span', { className: 'seat-details', text: details })));
    item.dataset.player = player.id;
    if (scored) {
      const score = el('b', { text: integer.format(player.total) });
      const gain = result ? el('small', { text: `+${integer.format(result.pts)}` }) : null;
      item.append(el('span', { className: 'seat-score' }, score, gain));
      if (revealing && result) countUp(score, player.total - result.pts, player.total, { delay: DROP * room.players.length + 300 });
    }
    if (hosting()) item.append(own ? el('span', { className: 'kick', ariaHidden: 'true' }) : kickButton(player));
    return item;
  }));
  if (revealing && !reducedMotion && !chatSheet.matches) {
    for (const item of list.children) {
      const [left, top] = before.get(item.dataset.player) ?? [item.offsetLeft, item.offsetTop];
      const x = left - item.offsetLeft;
      const y = top - item.offsetTop;
      if (x || y) {
        item.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }],
          { duration: 480, delay: DROP * room.players.length + 900, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' });
      }
    }
  }
  $('locked').hidden = !(room.locked && hosting());
}

let confirming = null;
/** Deux appuis : une exclusion ne doit pas partir d’un doigt qui glisse. */
function kickButton(player) {
  const asked = confirming === player.id;
  return el('button', {
    className: asked ? 'kick asked' : 'kick', type: 'button', text: asked ? 'Exclure ?' : '×',
    ariaLabel: asked ? `Confirmer l’exclusion de ${player.name}` : `Exclure ${player.name}`,
    onclick: () => {
      if (asked) connection.send('kick', { player: player.id });
      confirming = asked ? null : player.id;
      renderSeats();
      if (!asked) {
        document.querySelector('.kick.asked')?.focus();
        setTimeout(() => { if (confirming === player.id && room) { confirming = null; renderSeats(); } }, 4000);
      }
    },
  });
}
$('unlock').addEventListener('click', () => connection.send('lock', { locked: false }));

function renderMarks() {
  $('hud-round').textContent = `${room.round}/${room.rounds}`;
  $('round-marks').replaceChildren(...Array.from({ length: room.rounds }, (_, i) => el('li', {
    className: i + 1 < room.round ? 'done' : i + 1 === room.round ? 'now' : '',
  })));
}

// ---------- Attente ----------
for (let n = 1; n <= 20; n++) $('district').append(el('option', { value: n, text: n === 1 ? '1er' : `${n}e` }));

function renderWaiting() {
  fillSlides();
  const letters = [...room.code].map((letter) => el('span', { text: letter, ariaHidden: 'true' }));
  $('code-tiles').replaceChildren(el('span', { className: 'sr', text: [...room.code].join(' ') }), ...letters);
  $('settings').disabled = !hosting();
  for (const button of document.querySelectorAll('[data-setting]')) {
    button.setAttribute('aria-checked', String(String(room.settings[button.dataset.setting]) === button.dataset.value));
  }
  $('district-row').hidden = room.settings.area !== 'quartier';
  $('district').value = room.settings.arr;
  $('start').hidden = !hosting();
  $('start-help').textContent = !hosting() ? `${hostName()} lancera la partie.`
    : room.players.length === 1 ? 'Vous êtes seul pour l’instant. Vos amis peuvent aussi entrer en cours de partie.' : '';
}
for (const button of document.querySelectorAll('[data-setting]')) {
  button.addEventListener('click', () => configure({
    [button.dataset.setting]: button.dataset.setting === 'timer' ? +button.dataset.value : button.dataset.value,
  }));
}
$('district').addEventListener('change', () => configure({ arr: +$('district').value }));
const configure = (change) => connection.send('settings', { settings: { ...room.settings, ...change } });
$('start').addEventListener('click', () => connection.send('start'));

const roomLink = () => new URL('#' + room.code, location.href.split('#')[0]).href;
const canShare = !!navigator.share && matchMedia('(pointer: coarse)').matches;
$('share').textContent = canShare ? 'Inviter des amis' : 'Copier le lien';
$('share').addEventListener('click', async () => {
  try {
    if (canShare) await navigator.share({ title: 'Parisdle', text: `Rejoins mon salon Parisdle, code ${room.code}`, url: roomLink() });
    else {
      await navigator.clipboard.writeText(roomLink());
      $('share-status').textContent = 'Lien copié. Collez-le dans votre conversation.';
    }
  } catch (error) {
    // Presse-papiers refusé : le lien reste lisible et sélectionnable.
    if (error.name !== 'AbortError') $('share-status').textContent = roomLink();
  }
});

// ---------- Plan ----------
let map = null;
let styleReady = false;
let markers = [];
let lines = [];
let dots = [];
let shownPlace = null;
let guess = null;
let guessMarker = null;

const DROP = 110;
const OVERVIEW = 'vue d’ensemble';

/** La carte est un seul nœud déplacé d’un écran à l’autre. */
function mountMap(slotId, label) {
  const slot = $(slotId);
  if ($('map').parentElement !== slot) slot.prepend($('map'));
  openMap();
  map?.resize();
  map?.getCanvas().setAttribute('aria-label', label);
}

function openMap() {
  if (map) return;
  try { map = createParisMap('map'); } catch {
    setText('round-text', 'La carte ne peut pas s’ouvrir dans ce navigateur.');
    return;
  }
  map.on('style.load', () => {
    paintParisMap(map);
    for (const id of ['distances', 'dots']) map.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    // Un liseré sombre garde les couleurs claires lisibles sur le plan.
    for (const [id, color, extra, opacity] of [['outline', mapTheme().ink, 2, ['get', 'outline']], ['distances', ['get', 'color'], 0, 1]]) {
      map.addLayer({
        id, type: 'line', source: 'distances', layout: { 'line-cap': 'round' },
        paint: { 'line-color': color, 'line-width': ['+', ['get', 'width'], extra], 'line-opacity': opacity },
      });
    }
    map.addLayer({
      id: 'dots', type: 'circle', source: 'dots',
      paint: { 'circle-radius': 5.5, 'circle-color': ['get', 'color'], 'circle-stroke-width': 1.8, 'circle-stroke-color': mapTheme().ink },
    });
    styleReady = true;
    drawShapes();
  });
  map.once('load', () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  map.on('click', ({ lngLat, point }) => {
    if (room?.phase === 'guess') return placeGuess({ lat: lngLat.lat, lon: lngLat.lng });
    if (!styleReady) return;
    // Un doigt vise large : on cherche un repère autour du point touché.
    const [dot] = map.queryRenderedFeatures([[point.x - 12, point.y - 12], [point.x + 12, point.y + 12]], { layers: ['dots'] });
    if (dot) showPlace(dot.properties.round);
  });
  map.on('mouseenter', 'dots', () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', 'dots', () => { map.getCanvas().style.cursor = ''; });
  map.getCanvas().addEventListener('keydown', (event) => {
    if (room?.phase !== 'guess') return;
    if (event.key === ' ') {
      const { lat, lng } = map.getCenter();
      placeGuess({ lat, lon: lng });
    } else if (event.key === 'Enter') submitGuess();
    else return;
    event.preventDefault();
  });
  new ResizeObserver(() => {
    map.resize();
    fitShown(0);
  }).observe($('map'));
}

function drawShapes() {
  if (!styleReady) return;
  map.getSource('distances').setData({ type: 'FeatureCollection', features: lines });
  map.getSource('dots').setData({ type: 'FeatureCollection', features: dots });
}
const line = (from, to, color, width = 3, outline = 1) => ({
  type: 'Feature', properties: { color, width, outline },
  geometry: { type: 'LineString', coordinates: [[from.lon, from.lat], [to.lon, to.lat]] },
});

function addPin(at, player, label, delay = 0) {
  const pin = el('div', {
    className: player ? 'pin-wrap room-pin' : 'pin-wrap', role: 'img', ariaLabel: label,
    style: { ...(player ? tint(player.color) : {}), '--delay': `${delay}ms` },
  });
  if (player) {
    pin.append(el('span', { className: 'pin pin-drop' }, el('span', { className: 'pin-letter', text: initial(player.name) })));
  } else pin.append(el('span', { className: 'pulse' }), el('span', { className: 'pin pin-truth pin-drop' }));
  return addMarker(pin, at, 'bottom');
}
function addMarker(element, at, anchor) {
  const marker = new window.maplibregl.Marker({ element, anchor }).setLngLat([at.lon, at.lat]).addTo(map);
  markers.push(marker);
  return marker;
}

let drawing = 0;
function clearMap() {
  drawing++;
  markers.forEach((marker) => marker.remove());
  markers = [];
  lines = [];
  dots = [];
  guess = guessMarker = null;
  shownPlace = null;
  if (map) drawShapes();
}

/** Les repères tombent du plus loin au plus proche, puis les traits rejoignent le lieu. */
function showGuesses({ photo, guesses }, animated) {
  const players = new Map(room.players.map((player) => [player.id, player]));
  const placed = guesses.filter(({ player, guess: at }) => at && players.has(player)).sort((a, b) => b.d - a.d);
  const step = animated && !reducedMotion ? DROP : 0;
  const pins = new Map();
  // L’étiquette est posée en premier : elle passe sous les repères des joueurs, jamais devant.
  addMarker(el('div', { className: 'pin-wrap', ariaHidden: 'true', style: { '--delay': `${placed.length * step}ms` } },
    el('span', { className: 'pin-label truth', text: '1970' })), photo, 'bottom');
  placed.forEach(({ player, guess: at, d }, i) => {
    const owner = players.get(player);
    pins.set(player, addPin(at, owner, `${owner.name}, à ${distance(d)}`, i * step).getElement());
  });
  addPin(photo, null, 'Lieu de la photo', placed.length * step);
  const draw = (progress) => {
    lines = placed.map(({ player, guess: at }) => line(at, {
      lon: at.lon + (photo.lon - at.lon) * progress, lat: at.lat + (photo.lat - at.lat) * progress,
    }, PLAYER_COLORS[players.get(player).color]));
    drawShapes();
  };
  if (!step) draw(1);
  else {
    const current = drawing;
    const start = performance.now() + placed.length * step + 200;
    const grow = (now) => {
      if (current !== drawing) return;
      const progress = Math.min(1, (now - start) / 450);
      if (progress > 0) draw(1 - (1 - progress) ** 3);
      if (progress < 1) requestAnimationFrame(grow);
    };
    requestAnimationFrame(grow);
  }
  return pins;
}

function fitTo(places, duration, { top = 0, right = 0, maxZoom = 15.5 } = {}) {
  const bounds = new window.maplibregl.LngLatBounds();
  for (const at of places) if (at) bounds.extend([at.lon, at.lat]);
  const { width, height } = $('map').getBoundingClientRect();
  if (!width || !height || bounds.isEmpty()) return;
  const pad = Math.max(24, Math.min(64, Math.min(width, height) * 0.12));
  map.fitBounds(bounds, {
    padding: { top: pad + 34 + top, bottom: pad, left: pad, right: pad + 20 + right }, maxZoom, duration: reducedMotion ? 0 : duration,
  });
}
const pointsOf = ({ photo, guesses }) => [photo, ...guesses.map((entry) => entry.guess)];

/** Recadre ce qui est affiché, par exemple quand la fenêtre change de taille. */
function fitShown(duration) {
  if (!map || !room) return;
  if (room.phase === 'reveal') fitTo(pointsOf(room.reveal), duration);
  if (room.phase !== 'end') return;
  if (shownPlace === OVERVIEW) fitTo(room.recap.flatMap(pointsOf), duration, { maxZoom: 14 });
  else if (shownPlace !== null) {
    const beside = chatSheet.matches ? 0 : $('atlas-detail').offsetWidth;
    fitTo(pointsOf(room.recap[shownPlace]), duration, { right: beside, top: chatSheet.matches ? 44 : 10 });
  }
}

function placeGuess(at) {
  if (room?.phase !== 'guess' || !map) return;
  // Une fois validé, le repère affiché est celui que le serveur a gardé.
  const place = room.guess ?? at;
  guess = place;
  if (guessMarker) guessMarker.setLngLat([place.lon, place.lat]);
  else guessMarker = addPin(place, me(), 'Votre repère');
  renderAction();
}

let sentRound = '';
function submitGuess() {
  if (room?.phase !== 'guess' || !guess || room.guess || sentRound === shownStage) return;
  if (connection.send('guess', { round: room.round, point: guess })) sentRound = shownStage;
  renderAction();
}

// ---------- Photo ----------
const setSplit = bindCompare($('compare'), $('range'));
let photoRequest = null;
let photoBlob = null;

async function loadPhoto() {
  photoRequest?.abort();
  const request = photoRequest = new AbortController();
  const { round } = room;
  $('photo-error').hidden = true;
  $('compare').classList.add('compare-loading');
  for (let tries = 0; tries < 3; tries++) {
    try {
      const blob = await roundPhoto(seat, round, request.signal);
      if (request.signal.aborted) return;
      showBefore(URL.createObjectURL(blob));
      return;
    } catch {
      if (request.signal.aborted) return;
      await new Promise((resolve) => { setTimeout(resolve, 800); });
      if (request.signal.aborted) return;
    }
  }
  $('photo-error').hidden = false;
}
$('photo-retry').addEventListener('click', () => {
  if (room.phase === 'guess') return loadPhoto();
  $('photo-error').hidden = true;
  $('compare').classList.add('compare-loading');
  showRevealedBefore(room.reveal.photo);
});

function releaseBlob(blob = null) {
  if (photoBlob) URL.revokeObjectURL(photoBlob);
  photoBlob = blob;
}
function showBefore(blob) {
  releaseBlob(blob);
  delete $('before').dataset.backup;
  $('before').src = blob;
}
function showRevealedBefore(photo) {
  releaseBlob();
  showPhoto($('before'), photo, 'before', 1600);
}
$('before').addEventListener('load', ({ target }) => {
  // Le cadre épouse la photo, comme une diapositive : ni bandes ni recadrage.
  $('compare').style.setProperty('--ratio', (Math.min(2, Math.max(0.6, target.naturalWidth / target.naturalHeight))).toFixed(4));
  $('compare').classList.remove('compare-loading');
});
$('before').addEventListener('error', () => { $('photo-error').hidden = false; });

// Un clic suffit pour regarder un détail. Le second clic d’un double-clic ne doit pas annuler le zoom.
let zoomedAt = 0;
$('compare').addEventListener('click', (event) => {
  const { target, clientX, clientY, detail } = event;
  if (room?.phase !== 'guess' || target !== $('compare') || detail > 1 || target.classList.contains('compare-zoomed')) return;
  zoomedAt = event.timeStamp;
  target.dispatchEvent(new MouseEvent('dblclick', { clientX, clientY, bubbles: true }));
});
$('compare').addEventListener('dblclick', (event) => {
  if (event.isTrusted && event.timeStamp - zoomedAt < 600) event.stopImmediatePropagation();
}, true);
$('after').addEventListener('load', () => {
  if (room?.phase !== 'reveal') return;
  $('compare').classList.remove('compare-only-before');
  wiggleCompare($('compare'), setSplit, reducedMotion);
});

// ---------- Manche ----------
function openRound() {
  if (room.round === 1) track('Partie commencée', 'Salon');
  mountMap('plan', 'Plan de Paris. Flèches pour déplacer la carte, Espace pour poser le repère au centre, Entrée pour valider.');
  clearMap();
  $('compare').classList.add('compare-only-before');
  delete $('after').dataset.backup;
  $('after').removeAttribute('src');
  $('before').alt = 'Photographie de Paris prise en 1970 : retrouvez où elle a été prise';
  $('range').setAttribute('aria-label', 'Photo de 1970. Touches plus et moins pour zoomer.');
  loadPhoto();
  $('stamp').hidden = true;
  $('round-title').textContent = 'Où se tenait le photographe\u00a0?';
  $('round-text').textContent = 'Posez votre repère sur le plan, puis validez avant la fin du temps.';
  map?.fitBounds(PARIS, { padding: 20, duration: 0 });
  renderAction();
}

function openReveal() {
  const { photo, guesses } = room.reveal;
  mountMap('plan', 'Plan de Paris avec le lieu de la photo et les repères de tous les joueurs.');
  clearMap();
  photoRequest?.abort();
  $('photo-error').hidden = true;
  // La photo de la manche est déjà là, sauf pour qui arrive maintenant.
  if (!photoBlob || $('compare').classList.contains('compare-loading')) showRevealedBefore(photo);
  $('before').alt = `${photo.place} en 1970`;
  $('range').setAttribute('aria-label', 'Glisser pour comparer 1970 et aujourd’hui');
  showPhoto($('after'), photo, 'after', 1600);
  const mine = guesses.find(({ player }) => player === room.you);
  $('round-title').textContent = placeName(photo.place);
  $('round-text').textContent = mine?.guess ? `Votre repère est à ${distance(mine.d)} : ${points(mine.pts)}.`
    : 'Vous n’avez pas posé de repère cette fois.';
  const stamp = mine?.guess && stampFor(mine);
  $('stamp').hidden = !stamp;
  if (stamp) {
    $('stamp').className = `stamp t${stamp[1]} in`;
    $('stamp').textContent = stamp[2];
  }
  if (map) {
    fitShown(900);
    showGuesses(room.reveal, true);
  }
  renderAction();
}

function renderAction() {
  const button = $('action');
  let text = '';
  if (room.phase === 'guess') {
    const locked = !!room.guess || sentRound === shownStage;
    button.hidden = false;
    button.disabled = !guess || locked;
    setText('action', locked ? 'Repère validé' : guess ? 'Valider mon repère' : 'Posez votre repère');
    const missing = room.players.filter((player) => player.online && !player.played && player.id !== room.you).map(({ name }) => name);
    if (locked) text = missing.length ? `En attente de ${names(missing)}` : 'Tout le monde a joué';
  } else if (room.phase === 'reveal') {
    const last = room.round === room.rounds;
    button.hidden = !hosting();
    button.disabled = false;
    setText('action', last ? 'Voir le classement' : 'Manche suivante');
    text = `${hosting() ? 'Suite automatique' : last ? 'Classement final' : 'Manche suivante'} dans ${secondsLeft()}\u00a0s`;
  }
  setText('action-text', text);
}
$('action').addEventListener('click', () => (room.phase === 'guess' ? submitGuess() : connection.send('next')));

const secondsLeft = () => Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
/** Une seule transition jusqu’à zéro : la barre avance sans minuterie. */
function renderTimeBar() {
  const playing = room.phase === 'guess';
  $('time-bar').hidden = !playing;
  if (!playing) return;
  const bar = $('time-bar').firstElementChild;
  bar.style.transition = 'none';
  bar.style.transform = `scaleX(${Math.min(1, room.endsIn / (room.settings.timer * 1000))})`;
  bar.getBoundingClientRect();
  bar.style.transition = `transform ${room.endsIn}ms linear`;
  bar.style.transform = 'scaleX(0)';
}
function renderClock() {
  const playing = room?.phase === 'guess';
  $('timer').hidden = !playing;
  if (!playing && room?.phase !== 'reveal') return;
  const left = secondsLeft();
  const changed = $('timer-value').textContent !== String(left);
  setText('timer-value', String(left));
  for (const id of ['timer', 'time-bar']) $(id).classList.toggle('low', left <= 10);
  if (playing && changed && left <= 5 && left > 0 && !reducedMotion) {
    $('timer').animate([{ transform: 'scale(1.16)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
  }
  // Un repère posé mais pas validé compte quand même.
  if (playing && left === 0) submitGuess();
  renderAction();
}
setInterval(() => { if (room) renderClock(); }, 250);

// ---------- Fin ----------
let shownRecap = '';
function renderFinal(entering) {
  const ranking = byTotal();
  const recap = JSON.stringify([room.game, room.host, ranking]);
  if (!entering && recap === shownRecap) return;
  shownRecap = recap;
  const winners = ranking.filter(({ total }) => total === ranking[0].total);
  const won = winners.some(({ id }) => id === room.you);
  $('final-kicker').textContent = `${points(ranking[0].total)} sur ${integer.format(room.rounds * 5000)}`;
  $('final-title').textContent = room.players.length === 1 ? 'Partie terminée'
    : winners.length > 1 ? 'Égalité en tête' : won ? 'Vous remportez la partie' : `${winners[0].name} remporte la partie`;
  $('podium').classList.toggle('enter', entering);
  $('podium').replaceChildren(...ranking.slice(0, 3).map((player) => {
    const rank = 1 + ranking.filter(({ total }) => total > player.total).length;
    const score = el('span', { text: integer.format(player.total) });
    if (entering) countUp(score, 0, player.total, { delay: 350, duration: 900 });
    return el('li', { className: `rank-${rank}`, style: tint(player.color) },
      chip(player), el('b', { text: player.name }), score, el('small', { text: rank === 1 ? '1er' : `${rank}e` }));
  }));
  $('again').hidden = $('change').hidden = !hosting();
  $('final-help').textContent = hosting() ? '' : `${hostName()} peut relancer une partie.`;
  const place = entering ? null : shownPlace;
  $('recap').replaceChildren(...room.recap.map(recapCard));
  mountMap('final-map', 'Plan de Paris avec les cinq lieux et les repères de tous les joueurs.');
  if (Number.isInteger(place)) showPlace(place, false);
  else showOverview(entering ? 0 : 600);
  if (!entering) return;
  track('Partie terminée', 'Salon');
  // Ne pas couper la parole à quelqu’un qui écrit dans la discussion.
  if (!$('chat').contains(document.activeElement)) $('final-title').focus({ preventScroll: true });
}

function recapCard({ photo, guesses }, index) {
  const players = new Map(room.players.map((player) => [player.id, player]));
  const best = guesses.filter(({ guess: at }) => at).sort((a, b) => a.d - b.d)[0];
  const mine = guesses.find(({ player }) => player === room.you);
  const row = (name, d) => el('span', { className: 'recap-line' }, el('span', { text: name }), el('span', { text: distance(d) }));
  const button = el('button', { className: 'recap-card', type: 'button', ariaPressed: 'false', onclick: () => showPlace(index) },
    el('span', { className: 'recap-photo' },
      showPhoto(el('img', { alt: '', decoding: 'async' }), photo, 'before', 400), el('span', { className: 'place-number', text: index + 1 })),
    el('b', { text: placeName(photo.place) }),
    best ? row(best.player === room.you ? 'Vous' : players.get(best.player)?.name ?? 'Joueur parti', best.d) : el('span', { className: 'recap-line', text: 'Aucun repère posé' }),
    mine?.guess && best.player !== room.you ? row('Vous', mine.d) : null);
  return el('li', {}, button);
}

function pressCard(shown) {
  $('recap').querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === shown)));
  $('atlas').classList.toggle('focused', shown !== null);
  $('atlas-back').hidden = $('atlas-detail').hidden = shown === null;
}

/** Tous les repères de la partie : des points, pour rester lisible à huit joueurs. */
function showOverview(duration = 700) {
  pressCard(null);
  clearMap();
  shownPlace = OVERVIEW;
  if (!map) return;
  const colors = new Map(room.players.map((player) => [player.id, PLAYER_COLORS[player.color]]));
  room.recap.forEach(({ photo, guesses }, round) => {
    for (const { player, guess: at } of guesses) {
      if (!at) continue;
      lines.push(line(at, photo, colors.get(player), 2, 0.22));
      dots.push({ type: 'Feature', properties: { color: colors.get(player), round }, geometry: { type: 'Point', coordinates: [at.lon, at.lat] } });
    }
    const number = el('button', {
      className: 'place-number place-marker', type: 'button', text: round + 1, ariaLabel: `Lieu ${round + 1} : ${placeName(photo.place)}`,
      onclick: (event) => {
        event.stopPropagation();
        showPlace(round);
      },
    });
    addMarker(number, photo, 'center');
  });
  drawShapes();
  fitShown(duration);
}

/** Un seul lieu, de près : les repères portent les initiales et la liste donne les distances. */
function showPlace(index, animated = true) {
  const entry = room.recap[index];
  pressCard(index);
  clearMap();
  shownPlace = index;
  const players = new Map(room.players.map((player) => [player.id, player]));
  const pins = map ? showGuesses(entry, animated) : new Map();
  const results = entry.guesses.filter(({ player }) => players.has(player)).sort((a, b) => (a.d ?? Infinity) - (b.d ?? Infinity));
  $('atlas-place').textContent = placeName(entry.photo.place);
  $('atlas-guesses').replaceChildren(...results.map((result) => {
    const player = players.get(result.player);
    const pin = pins.get(result.player);
    const lift = ({ type, pointerType }) => pin?.classList.toggle('lifted', type === 'pointerenter' && pointerType === 'mouse' && !chatSheet.matches);
    return el('li', { onpointerenter: lift, onpointerleave: lift }, chip(player), el('b', { text: player.name }),
      el('span', { text: distance(result.d) }), el('small', { text: result.guess ? `+${integer.format(result.pts)}` : '' }));
  }));
  fitShown(animated ? 900 : 0);
  if (chatSheet.matches && animated) $('final-map').scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
}
$('atlas-back').addEventListener('click', () => {
  const card = $('recap').querySelectorAll('button')[shownPlace];
  showOverview();
  card?.focus({ preventScroll: true });
});
$('atlas').addEventListener('keydown', (event) => { if (event.key === 'Escape' && !$('atlas-back').hidden) $('atlas-back').click(); });
$('again').addEventListener('click', () => connection.send('start'));
$('change').addEventListener('click', () => connection.send('lobby'));

// ---------- Discussion ----------
let lastMessage = 0;
let unread = 0;
const chatVisible = () => !chatSheet.matches || body.classList.contains('chatting');

function addMessage({ id, text, name, color, from }, history) {
  if (id <= lastMessage) return;
  lastMessage = id;
  const list = $('messages');
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  const own = from && from === room?.you;
  list.append(from ? el('li', { className: own ? 'message own' : 'message', style: tint(color) }, el('b', { text: name }), el('span', { text }))
    : el('li', { className: 'message event', text }));
  if (atBottom || own) list.scrollTop = list.scrollHeight;
  if (from && !own && !history && !chatVisible()) setUnread(unread + 1);
}
function setUnread(count) {
  unread = count;
  $('unread').textContent = count > 9 ? '9+' : count;
  $('unread').hidden = !count;
}
function setChat(open) {
  body.classList.toggle('chatting', open);
  $('chat-open').setAttribute('aria-expanded', String(open));
  if (!open) return;
  setUnread(0);
  $('messages').scrollTop = $('messages').scrollHeight;
  $('message').focus({ preventScroll: true });
}
$('chat-open').addEventListener('click', () => setChat(!body.classList.contains('chatting')));
$('chat-close').addEventListener('click', () => {
  setChat(false);
  $('chat-open').focus();
});
$('chat').addEventListener('keydown', (event) => { if (event.key === 'Escape' && chatSheet.matches) $('chat-close').click(); });
$('chat-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = cleanMessage($('message').value);
  if (!text) return;
  const sent = connection.send('chat', { text });
  $('chat-status').textContent = sent ? '' : 'Message non envoyé : la connexion est coupée.';
  if (sent) $('message').value = '';
});

// ---------- Démarrage ----------
$('code').placeholder = '·'.repeat(CODE_LENGTH);
const saved = savedSeat();
const invited = readCode(location.hash);
if (saved && (!invited || invited === saved.code)) {
  seat = saved;
  setState('joining');
  $('joining-text').textContent = `Retour dans le salon ${saved.code}…`;
  start(saved);
} else showDoor();
