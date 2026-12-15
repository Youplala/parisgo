/* Parisdle — le jeu de Paris GO
   Une photo de 1970, une carte d'aujourd'hui : posez votre repère.
   Données : photos.json, généré par scripts/build-game-data.mjs depuis le snapshot public.
   Les parties vérifiées et leur classement sont calculés par le Worker. */
import { arrondissementNumber, dayNumber, distanceMetres, isDailyDate, parisDate, parisMidnight, ROUNDS, shuffle } from './game-rules.mjs';
import { DEFAULT_SETTINGS, HINT_FULL_COST, HINT_PEEK_COST, normalizeGameStorage, readGameStorage, STORE_KEY } from './storage.mjs?v=bande';
import { editionUrl, playUrl, todayUrl } from './daily-urls.mjs';
import { hintBandAt, hintBounds } from './hint-region.mjs?v=bande';
import { distanceToSquare, freePhotos, nearestPointInSquare, squareCenter, squareContains, squareFeature } from './mission.mjs';
import { MAX_POINTS, pointsFor } from './scoring.mjs';
import { bestRound, peerStats, rankingSummary, roundFact } from './ranking.mjs';
import { drawDistribution } from './distribution.mjs';
import { verifiedChallenges } from './challenge-config.mjs';
import { createAttempt, fetchRoundHint, fetchRoundPhoto, inspectInvite, INVITE_PARAM, loadLobby, rememberAttempt, resumeAttempt, savedAttempt, sendGuess, verifiedChallengeUrl } from './verified-challenge.mjs?v=quotidien';
import { track } from '../assets/clicks.mjs';
import { bindCompare, wiggleCompare } from '../assets/compare.mjs?v=zoom';
import { createGameSound } from './arcade-sound.mjs';

(() => {
  'use strict';

  const GAME_NAME = 'Parisdle';
  const SITE_URL = 'https://youplala.github.io/parisgo/';
  const FICHE_URL = 'https://observatoire-photo.paris/map#/fiche/element/';
  const onTodayPage = location.pathname === todayUrl.pathname;
  const PARIS = [[2.2242, 48.8156], [2.4699, 48.9022]];
  const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

  const $ = (id) => document.getElementById(id);
  const maplibregl = window.maplibregl;
  const fmtEdition = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeZone: 'UTC' });
  const fmtInt = new Intl.NumberFormat('fr-FR');
  const fmtKm = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sound = createGameSound();
  const soundToggle = $('sound-toggle');
  const gameSoundSlot = soundToggle.parentElement;
  function renderSound() {
    soundToggle.setAttribute('aria-pressed', String(!sound.isMuted()));
    soundToggle.title = sound.isMuted() ? 'Son coupé' : 'Son activé';
  }
  if (window.AudioContext || window.webkitAudioContext) {
    renderSound();
    soundToggle.hidden = false;
    soundToggle.addEventListener('click', () => {
      sound.setMuted(!sound.isMuted());
      renderSound();
      sound.play('click');
    });
  }

  // ---------- Calculs ----------
  function formatDistance(m) {
    if (m == null) return '—';
    return m < 1000 ? Math.round(m) + ' m' : fmtKm.format(m / 1000) + ' km';
  }
  function tier(r) {
    if (r.d != null && r.d <= 50) return 5;
    if (r.pts >= 3000) return 4;
    if (r.pts >= 1750) return 3;
    if (r.pts >= 750) return 2;
    return 1;
  }
  const EMOJI = { 5: '🎯', 4: '🟩', 3: '🟨', 2: '🟧', 1: '🟥' };
  const STAMP = { 5: 'Dans le mille', 4: 'Bien vu', 3: 'Pas loin', 2: 'Dans le coin', 1: 'Perdu' };
  /** Environ 80 m par minute de marche. */
  function walkLabel(d) {
    if (d == null) return '';
    const min = Math.round(d / 80);
    if (min < 1) return 'à deux pas';
    if (min >= 90) return 'à ' + fmtKm.format(min / 60) + '\u00a0h à pied';
    return 'à ' + min + '\u00a0min à pied';
  }
  function verdict(total) {
    if (total >= 21000) return 'Flâneur légendaire';
    if (total >= 15000) return 'Un œil de Parisien';
    if (total >= 9000) return 'Bon promeneur';
    if (total >= 4000) return 'Touriste averti';
    return 'Perdu dans le métro';
  }
  const arrLabel = (n) => (n === 1 ? '1er' : n + 'e');

  // ---------- Dates de Paris ----------
  function untilParisMidnight() {
    const left = Math.max(0, Math.floor((parisMidnight() - Date.now()) / 1000));
    return Math.floor(left / 3600) + ' h ' + String(Math.floor((left % 3600) / 60)).padStart(2, '0');
  }

  // ---------- Stockage local ----------
  let storageRepaired = false;
  let storageUnavailable = false;
  function load() {
    if (storageUnavailable) return null;
    const { data, repaired } = readGameStorage(() => localStorage.getItem(STORE_KEY));
    storageRepaired ||= repaired;
    return data;
  }
  const store = load() ?? normalizeGameStorage({}).data;
  function save(changes) {
    Object.assign(store, load(), changes);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch {
      storageUnavailable = true;
    }
  }
  function reportStorageRepair() {
    if (!storageRepaired) return;
    toast('Certaines données locales étaient illisibles. Les données valides ont été conservées.');
    storageRepaired = false;
  }

  // ---------- Images ----------
  let imagePrefix = 'https://i0.wp.com/';
  let protectedPhotoRequest;
  let protectedPhotoUrl;
  let protectedHintRequest;
  let protectedHintUrl;
  const imageUrl = (path, width) => imagePrefix + path.replace(/^observatoire-photo\.paris\/uploads\//, 'opppp.cartes.xyz/uploads/') + '?ssl=1&w=' + width;
  const photoWidth = () => Math.min(2000, Math.round(Math.max(window.innerWidth * 0.75, 700) * Math.min(window.devicePixelRatio || 1, 2) / 100) * 100);
  function preload(path, width) {
    const img = new Image();
    img.decoding = 'async';
    img.src = imageUrl(path, width);
  }
  function clearProtectedPhoto() {
    protectedPhotoRequest?.abort();
    protectedPhotoRequest = null;
    if (protectedPhotoUrl) URL.revokeObjectURL(protectedPhotoUrl);
    protectedPhotoUrl = null;
    protectedHintRequest?.abort();
    protectedHintRequest = null;
    if (protectedHintUrl) URL.revokeObjectURL(protectedHintUrl);
    protectedHintUrl = null;
  }

  // ---------- Carte : OpenFreeMap, sans clé ni traçage, aux teintes de l'app ----------
  let map;
  try {
    map = new maplibregl.Map({
      container: 'map',
      style: STYLE_URL,
      bounds: PARIS,
      fitBoundsOptions: { padding: 20 },
      maxBounds: [[2.05, 48.72], [2.64, 48.99]],
      minZoom: 9.6,
      maxZoom: 18.5,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
      locale: {
        'NavigationControl.ZoomIn': 'Zoomer sur le plan',
        'NavigationControl.ZoomOut': 'Dézoomer sur le plan',
        'AttributionControl.ToggleAttribution': 'Afficher les crédits de la carte',
      },
    });
  } catch {
    setStateOnLoadError('La carte ne peut pas s’ouvrir dans ce navigateur.');
    return;
  }
  let mapReady = false;
  let mapFailed = false;
  const mapStatus = $('map-status');
  $('map').appendChild(mapStatus);
  function showMapError() {
    clearTimeout(mapLoadId);
    mapFailed = true;
    mapReady = false;
    mapStatus.hidden = false;
    setAction('Carte indisponible', false);
  }
  map.on('error', () => {
    if (!mapReady && !styleReady) showMapError();
  });
  let mapLoadId = setTimeout(showMapError, 12000);
  map.on('idle', () => {
    if (!styleReady || mapReady) return;
    clearTimeout(mapLoadId);
    mapReady = true;
    mapFailed = false;
    mapStatus.hidden = true;
    updateAction();
    if (document.body.dataset.state === 'guess') startTimer();
  });
  $('map-retry').addEventListener('click', () => {
    mapFailed = false;
    styleReady = false;
    mapStatus.hidden = true;
    mapLoadId = setTimeout(showMapError, 12000);
    map.setStyle(STYLE_URL, { diff: false });
    updateAction();
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  map.on('webglcontextlost', showMapError);
  map.once('load', () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  /** Pendant que la mini-carte grandit ou rétrécit, elle garde la même étendue : on agrandit le plan, on ne dézoome pas. */
  let heldBounds = null;
  new ResizeObserver(() => {
    map.resize();
    if (heldBounds) map.fitBounds(heldBounds, { padding: 0, duration: 0 });
    if (document.body.dataset.state === 'end' && atlasPoints.length) fitAtlas(0);
  }).observe($('map'));

  const theme = getComputedStyle(document.documentElement);
  const mapInk = theme.getPropertyValue('--map-ink').trim();
  const mapAccent = theme.getPropertyValue('--map-accent').trim();
  const mapPaper = theme.getPropertyValue('--map-paper').trim();
  const mapMuted = theme.getPropertyValue('--map-muted').trim();
  const mapGuess = theme.getPropertyValue('--map-guess').trim();
  const PAINT = {
    background: { 'background-color': mapPaper },
    water: { 'fill-color': '#98c9e6' },
    waterway: { 'line-color': '#98c9e6' },
    park: { 'fill-color': '#c9e0bb', 'fill-opacity': 1 },
    landcover_wood: { 'fill-color': '#c9e0bb' },
    landuse_residential: { 'fill-color': '#f4ecd8' },
    building: { 'fill-color': '#e7dcc6', 'fill-outline-color': '#dbcdb5' },
    highway_minor: { 'line-color': '#fffdf9' },
    highway_major_inner: { 'line-color': '#ffffff' },
    highway_major_casing: { 'line-color': '#ddd5c8' },
  };
  let labelLayers = [];
  let styleReady = false;
  let contestSquares = [];
  let gridFeatures = [];
  let contestGridVisible = false;
  let activeSquares = [];
  let lineFeatures = [];
  const featureCollection = (features) => ({ type: 'FeatureCollection', features });
  map.on('style.load', () => {
    for (const [id, paint] of Object.entries(PAINT)) {
      if (!map.getLayer(id)) continue;
      for (const [k, v] of Object.entries(paint)) {
        try { map.setPaintProperty(id, k, v); } catch { /* propriété absente */ }
      }
    }
    labelLayers = [];
    for (const layer of map.getStyle().layers) {
      if (layer.type !== 'symbol') continue;
      labelLayers.push(layer.id);
      if (!/shield/.test(layer.id)) {
        try { map.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', 'name:fr'], ['get', 'name']]); } catch { /* sans texte */ }
      }
      try {
        map.setPaintProperty(layer.id, 'text-color', layer.id.startsWith('water') ? '#4d6f80' : mapInk);
        map.setPaintProperty(layer.id, 'text-halo-color', mapPaper);
      } catch { /* sans texte */ }
    }
    map.addSource('lines', { type: 'geojson', data: featureCollection(lineFeatures) });
    map.addLayer({
      id: 'lines', type: 'line', source: 'lines',
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['==', ['get', 'kind'], 'selected'], mapAccent, mapInk],
        'line-opacity': ['case', ['==', ['get', 'kind'], 'other'], 0.55, 1],
        'line-width': ['match', ['get', 'kind'], 'selected', 3, 'other', 2, 2.5],
        'line-dasharray': [0.1, 3],
      },
    });
    map.addLayer({
      id: 'recap-guesses', type: 'circle', source: 'lines',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': ['case', ['==', ['get', 'kind'], 'selected'], 5.5, 3.5],
        'circle-color': ['case', ['==', ['get', 'kind'], 'selected'], mapAccent, mapMuted],
        'circle-stroke-width': 1.5,
        'circle-stroke-color': mapPaper,
      },
    });
    map.addSource('contest-grid', { type: 'geojson', data: featureCollection([]) });
    map.addLayer({
      id: 'contest-grid', type: 'line', source: 'contest-grid',
      paint: { 'line-color': mapMuted, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.19, 14, 0.43] },
    });
    map.addSource('contest-focus', { type: 'geojson', data: featureCollection([]) });
    const squareColor = ['match', ['get', 'kind'], 'guess', mapGuess, mapAccent];
    map.addLayer({ id: 'contest-fill', type: 'fill', source: 'contest-focus', paint: { 'fill-color': squareColor, 'fill-opacity': 0.23 } });
    map.addLayer({ id: 'contest-outline', type: 'line', source: 'contest-focus', paint: { 'line-color': squareColor, 'line-width': 2.5 } });
    styleReady = true;
    setContestGrid(contestGridVisible);
    setActiveSquares(activeSquares);
    applyLabels();
  });
  let labelsHidden = false;
  function setLabelsHidden(hidden) {
    labelsHidden = hidden;
    applyLabels();
  }
  function applyLabels() {
    if (!styleReady) return;
    for (const id of labelLayers) {
      try { map.setLayoutProperty(id, 'visibility', labelsHidden ? 'none' : 'visible'); } catch { /* couche absente */ }
    }
  }
  function setLines(pairs, selected = null) {
    lineFeatures = pairs.flatMap((pair, index) => {
      if (!pair) return [];
      const [a, b] = pair;
      const start = [a.lon, a.lat];
      const properties = { kind: selected == null ? 'round' : index === selected ? 'selected' : 'other' };
      const line = { type: 'Feature', properties, geometry: { type: 'LineString', coordinates: [start, [b.lon, b.lat]] } };
      if (selected == null) return [line];
      return [line, { type: 'Feature', properties, geometry: { type: 'Point', coordinates: start } }];
    });
    if (styleReady) map.getSource('lines')?.setData(featureCollection(lineFeatures));
  }
  function setContestGrid(visible) {
    contestGridVisible = visible;
    if (styleReady) map.getSource('contest-grid')?.setData(featureCollection(visible ? gridFeatures : []));
  }
  function setActiveSquares(squares) {
    activeSquares = squares;
    if (styleReady) map.getSource('contest-focus')?.setData(featureCollection(squares));
  }
  const pickedSquare = (guess) => guess && contestSquares.find((bounds) => squareContains(bounds, guess));

  let markers = [];
  function addPin(kind, at, opts = {}) {
    const el = document.createElement('div');
    el.className = 'pin-wrap';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', kind === 'truth' ? '1970, lieu de la photo' : opts.label ? 'Vous, votre repère' : 'Votre repère');
    el.innerHTML = (opts.label ? '<span class="pin-label ' + kind + '">' + esc(opts.label) + '</span>' : '')
      + (opts.pulse ? '<span class="pulse"></span>' : '')
      + '<span class="pin pin-' + kind + ' pin-drop"></span>';
    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom', draggable: !!opts.draggable }).setLngLat([at.lon, at.lat]).addTo(map);
    markers.push(marker);
    return marker;
  }
  function clearMap() {
    markers.forEach((m) => m.remove());
    markers = [];
    setLines([]);
    setContestGrid(false);
    setActiveSquares([]);
  }
  function fitTo(points, maxZoom, { duration = 900, reserveZoom = false } = {}) {
    const b = new maplibregl.LngLatBounds();
    points.forEach((p) => b.extend([p.lon, p.lat]));
    const box = $('map').getBoundingClientRect();
    const pad = Math.max(40, Math.min(90, Math.round(Math.min(box.width, box.height) * 0.16)));
    // Les étiquettes « Vous » et « 1970 » dépassent au-dessus des repères : on garde de la place en haut.
    const padding = { top: pad + 44, bottom: pad, left: pad, right: reserveZoom ? Math.max(94, pad) : pad };
    map.fitBounds(b, { padding, maxZoom, duration: reducedMotion ? 0 : duration });
  }
  function resetView(duration = 600) {
    map.fitBounds(PARIS, { padding: 20, duration: reducedMotion ? 0 : duration });
  }
  /** La carte est un seul nœud déplacé d'un écran à l'autre. */
  function mountMap(slotId) {
    const slot = $(slotId);
    if ($('map').parentElement !== slot) slot.appendChild($('map'));
    map.getCanvas().setAttribute('aria-label', slotId === 'slot-dock'
      ? 'Plan de Paris. Flèches pour déplacer la carte, Espace pour ' + (roundIsMission() ? 'choisir le carré au centre' : 'poser le repère au centre') + ', Entrée pour valider, Échap pour réduire le plan.'
      : 'Plan de Paris avec les emplacements révélés.');
    requestAnimationFrame(() => map.resize());
  }

  // ---------- État ----------
  let allPhotos = [];
  let missions = [];
  let lobbyPhoto;
  let demoPair;
  let dailyPhotos;
  let photosById = new Map();
  let arrCounts = new Map();
  const game = {
    kind: 'free', date: '', settings: null, photos: [], index: 0, rounds: [],
    guess: null, guessMarker: null, hintCost: 0, hintOpen: false, opponent: null, verified: null,
  };
  let verifiedInvite = null;
  let startingAttempt = false;
  let timerId = null;
  let blinkId = null;
  const defaultHintRegion = () => hintBandAt(hintBandAxis(), 50);
  let hintSelection = null;
  let hintFrameRegion = null;
  let reviewIndex = null;
  let reviewCamera = null;
  const progressButtons = [...$('progress-marks').querySelectorAll('button')];

  function setRoundReview(index) {
    reviewIndex = index;
    document.body.toggleAttribute('data-round-review', index !== null);
  }
  function setState(state) {
    if (state !== 'guess' && $('photo-dialog').open) closePhotoDialog(false);
    const soundSlot = state === 'lobby' ? $('lobby-utilities') : gameSoundSlot;
    if (soundToggle.parentElement !== soundSlot) soundSlot.append(soundToggle);
    setRoundReview(null);
    reviewCamera = null;
    document.body.dataset.state = state;
  }
  const current = () => game.photos[game.index];
  const roundIsMission = () => !!(current()?.mission || current()?.bounds);
  const total = () => game.rounds.reduce((s, r) => s + r.pts, 0);
  const isDaily = () => game.kind === 'daily';
  const kindLabel = () => isDaily() ? 'Partie du jour' : game.kind === 'challenge' ? 'Défi' : 'Partie libre';
  const playKey = () => game.kind === 'challenge' ? location.search : 'free';
  const stateSlot = () => game.kind === 'challenge' ? 'challenge' : 'active';
  const setNotice = (message = '') => {
    $('lobby-notice').textContent = message;
    $('lobby-notice').hidden = !message;
  };

  // ---------- Lobby ----------
  function renderSettings() {
    const s = store.settings;
    document.querySelectorAll('[data-setting]').forEach((b) => {
      const v = b.dataset.setting === 'timer' ? +b.dataset.value : b.dataset.value;
      const selected = s[b.dataset.setting] === v;
      b.setAttribute('aria-checked', String(selected));
      b.tabIndex = selected ? 0 : -1;
    });
    document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(!!s.modes[b.dataset.mode])));
    $('arr-wrap').hidden = s.area !== 'quartier';
    $('arr-select').value = String(s.arr);
    const active = describeSettings(s).filter((label) => label !== 'Sans chrono' && label !== 'Tout Paris');
    $('free-summary').textContent = active.join(' · ');
  }
  function describeSettings(s) {
    const chips = [s.timer ? s.timer + ' s par manche' : 'Sans chrono', s.area === 'quartier' ? arrLabel(s.arr) + ' arrondissement' : 'Tout Paris'];
    if (s.modes.blink) chips.push('Éclair');
    if (s.modes.mono) chips.push('Noir et blanc');
    if (s.modes.nozoom) chips.push('Sans loupe');
    if (s.modes.nolabels) chips.push('Sans noms');
    return chips;
  }
  function openLobby() {
    stopTimers();
    clearProtectedPhoto();
    game.verified = null;
    $('home-btn').disabled = false;
    setNotice();
    store.days = load()?.days ?? store.days;
    clearMap();
    setLabelsHidden(false);
    mountMap('slot-dock');
    setState('lobby');
    $('mode-label').textContent = '';
    $('verified-btn').hidden = !verifiedInvite;
    $('verified-summary').textContent = verifiedInvite ? fmtInt.format(verifiedInvite.score) + ' pts à battre' : '';
    renderSettings();
    showLobbyPair();
    const recent = verifiedChallenges ? savedAttempt('free') : (load() ?? store).active;
    $('resume-btn').hidden = !recent || (recent.rounds?.length ?? 0) >= ROUNDS;

    const today = parisDate();
    const saved = verifiedChallenges ? savedAttempt('day:' + today) : store.days[today];
    renderDailyCard(today, saved?.rounds ?? []);
    $('record').textContent = store.best ? 'Votre record : ' + fmtInt.format(store.best) + ' pts' : '';
    reportStorageRepair();
  }

  function renderDailyCard(today, rounds) {
    $('lobby-number').textContent = dayNumber(today);
    $('lobby-date').dateTime = today;
    $('lobby-date').textContent = capitalise(fmtEdition.format(new Date(today)));
    if (rounds.length >= ROUNDS) {
      const sum = rounds.reduce((s, r) => s + r.pts, 0);
      $('daily-title').textContent = fmtInt.format(sum) + ' pts  ' + rounds.map((r) => EMOJI[tier(r)]).join('');
      $('daily-status').textContent = 'Revoir ma partie · la suivante dans ' + untilParisMidnight();
    } else {
      $('daily-title').textContent = rounds.length ? 'Reprendre la partie du jour' : 'Jouer la partie du jour';
      $('daily-status').textContent = rounds.length ? 'Manche ' + (rounds.length + 1) + '/' + ROUNDS : '';
    }
  }

  /** Le slider de l'accueil : une vraie paire avant/après, qui se balance une fois pour inviter à glisser. */
  function showLobbyPair() {
    const pair = lobbyPhoto = demoPair ?? shuffle(allPhotos)[0];
    if (!pair) return;
    $('lob-full').disabled = false;
    const cmp = $('lobby-compare');
    showComparison(cmp, pair, 'lob-before', 'lob-after', 'lob-range');
    $('lob-number').textContent = pair.callNumber || '';
    $('lob-place').textContent = capitalise(pair.place || 'Paris');
    $('lob-archive').textContent = '1970 · ' + pair.author1970 + ', BHVP' + (pair.callNumber ? ' · ' + pair.callNumber : '');
    $('lob-present').textContent = 'Aujourd’hui · ' + (pair.author || 'Contributeur anonyme') + ', Observatoire photo participatif';
    wiggleCompare(cmp, lobbySplit, reducedMotion);
  }

  // ---------- Démarrage ----------
  function startDaily(date) {
    if (verifiedChallenges) return beginVerified('day:' + date, { date }, onTodayPage ? '' : editionUrl(date).search);
    if (!dailyPhotos) return;
    store.days = load()?.days ?? store.days;
    const saved = store.days[date];
    game.kind = 'daily';
    game.verified = null;
    game.date = date;
    game.settings = DEFAULT_SETTINGS;
    game.opponent = null;
    game.photos = dailyPhotos(date, photosById, saved?.ids);
    game.rounds = saved?.rounds?.slice() ?? [];
    game.index = game.rounds.length;
    if (!saved) track('Partie commencée', kindLabel());
    if (game.index >= ROUNDS) finish(true);
    else startRound(saved?.progress);
    reportStorageRepair();
  }
  function startFree(photos, settings, challenge, opponent, saved) {
    if (photos.length < ROUNDS) {
      setNotice('Il manque des photos dans ce secteur. Choisissez un autre terrain.');
      return;
    }
    game.kind = challenge ? 'challenge' : 'free';
    game.verified = null;
    game.date = parisDate();
    game.settings = structuredClone(settings);
    game.opponent = opponent;
    game.photos = photos;
    game.rounds = saved?.rounds?.slice() ?? [];
    game.index = game.rounds.length;
    if (!saved) track('Partie commencée', kindLabel());
    if (game.index >= ROUNDS) finish(true);
    else startRound(saved?.progress);
    reportStorageRepair();
  }
  function resumeFree() {
    if (verifiedChallenges) return beginVerified('free', null, '?partie=1');
    const saved = (load() ?? store).active;
    if (saved?.key !== 'free') return;
    const photos = saved.ids.map((id) => photosById.get(id) ?? { id, unavailable: true });
    startFree(photos, saved.settings, false, null, saved);
  }

  function applyVerifiedState(state) {
    game.verified.shareId = state.shareId;
    game.verified.comparison = state.comparison;
    game.opponent = state.opponent;
    game.photos = state.rounds.map(({ photo }) => photo.unavailable ? photo : { ...photo, arr: arrondissementNumber(photo.place) });
    game.rounds = state.rounds.map(({ photo, ...round }) => ({ ...round, id: photo.id }));
    if (state.nextPhoto) game.photos.push(state.nextPhoto);
  }

  function startVerifiedGame(key, token, state, saved) {
    game.kind = state.kind;
    game.date = state.date;
    game.settings = state.settings;
    game.verified = { key, token, pending: false, shareId: null };
    applyVerifiedState(state);
    game.index = game.rounds.length;
    if (!saved) track('Partie commencée', kindLabel());
    if (game.index === ROUNDS) {
      persistProgress(false);
      finish(true);
    } else startRound(saved?.progress?.index === game.index ? saved.progress : null);
  }

  async function beginVerified(key, body, search, resume = true) {
    if (startingAttempt) return;
    startingAttempt = true;
    const state = document.body.dataset.state;
    try {
      const saved = resume ? savedAttempt(key) : null;
      let attempt;
      if (saved) {
        try { attempt = await resumeAttempt(saved.token); }
        catch (error) {
          if (error.status !== 404) throw error;
          rememberAttempt(key, null);
        }
      }
      if (!attempt && body) attempt = await createAttempt(body);
      if (document.body.dataset.state !== state) return;
      if (!attempt) {
        returnToLobby();
        setNotice('Cette partie n’est plus disponible.');
        return;
      }
      if (attempt.token) rememberAttempt(key, { token: attempt.token, rounds: [] });
      history.replaceState(null, '', location.pathname + search);
      startVerifiedGame(key, attempt.token ?? saved.token, attempt, attempt.token ? null : saved);
    } catch (error) {
      if (document.body.dataset.state !== state) return;
      const message = error.status === 404 || error.status === 409 ? 'Cette partie n’est plus disponible.' : 'Impossible de lancer la partie. Réessayez.';
      if (state === 'loading') setStateOnLoadError(message);
      else if (state === 'lobby') setNotice(message);
      else toast(message);
    } finally {
      startingAttempt = false;
    }
  }

  async function openVerified(invite) {
    if (!verifiedChallenges) {
      openLobby();
      setNotice('Les défis vérifiés sont disponibles dans la version locale de Parisdle.');
      return;
    }
    if (!invite) return beginVerified('free', null, '?partie=1');
    const key = 'invite:' + invite;
    if (savedAttempt(key)) return beginVerified(key, { invite }, new URL(verifiedChallengeUrl(invite)).search);
    if (invite) {
      try {
        const info = await inspectInvite(invite);
        if (document.body.dataset.state !== 'loading') return;
        verifiedInvite = { id: invite, score: info.score };
      } catch (error) {
        if (document.body.dataset.state !== 'loading') return;
        if (error.status !== 404) throw error;
        openLobby();
        setNotice('Ce lien de défi n’est plus disponible.');
        return;
      }
    }
    openLobby();
  }

  // ---------- Manche ----------
  function modeLabel() {
    if (isDaily()) return dayNumber(game.date) === dayNumber(parisDate()) ? 'Partie du jour n°' + dayNumber(game.date) : 'Archives · n°' + dayNumber(game.date);
    const chips = describeSettings(game.settings).filter((c) => c !== 'Sans chrono' && c !== 'Tout Paris');
    return (game.kind === 'challenge' ? 'Défi' : 'Partie libre') + (chips.length ? ' · ' + chips.join(', ') : '');
  }
  function startRound(progress) {
    stopTimers();
    clearProtectedPhoto();
    const photo = current();
    const stage = $('stage');
    const img = $('photo');
    img.hidden = true;
    img.onload = null;
    img.onerror = null;
    img.removeAttribute('src');
    img.classList.remove('ready');
    stage.classList.remove('loaded', 'blinked', 'photo-failed', 'hint-full');
    $('photo-enlarge').disabled = true;
    const { blink, mono, nozoom, nolabels } = game.settings.modes;
    const mission = roundIsMission();
    game.guess = mission && !pickedSquare(progress?.guess) ? null : progress?.guess ?? null;
    game.guessMarker = null;
    game.hintCost = mission ? 0 : photo.hintCost ?? progress?.hintCost ?? 0;
    game.hintRegion = game.verified ? photo.hintRegion ?? null : progress?.hintRegion ?? null;
    game.hintOpen = progress?.hintOpen ?? false;
    game.hintReady = false;
    game.deadline = progress?.deadline ?? null;
    game.blinkEnds = progress?.blinkEnds ?? null;
    document.body.classList.toggle('mono', mono);
    document.body.classList.toggle('nozoom', nozoom);
    $('photo-viewport').tabIndex = nozoom ? -1 : 0;

    clearMap();
    setLabelsHidden(nolabels);
    mountMap('slot-dock');
    setState('guess');
    setContestGrid(mission);
    const missionOutsideArea = photo.bounds && game.settings.area === 'quartier' && photo.arr !== game.settings.arr;
    $('dock-title').textContent = missionOutsideArea ? 'Mission terrain · Tout Paris' : mission ? 'Mission terrain · carré de 250 m' : 'Plan de Paris';
    game.validateLabel = mission ? 'Valider ce carré' : 'Valider ce point';
    setDockOpen(dockPinned, { instant: true });
    document.querySelector('.result').scrollTop = 0;
    window.scrollTo(0, 0);
    resetView(0);
    $('mode-label').textContent = isDaily() ? 'Défi n°' + dayNumber(game.date) : modeLabel();
    $('hud-timer-wrap').hidden = true;
    renderHud();
    $('mount-n').textContent = 'N° ' + (game.index + 1);
    game.stripX = photo.stripX ?? progress?.stripX ?? (0.14 + Math.random() * 0.48);
    $('now-strip').hidden = true;
    $('hint-year').hidden = true;
    $('hint-text').hidden = true;
    $('hint-full-btn').hidden = true;
    $('hint-full-btn').disabled = false;
    $('now-img').onload = null;
    $('now-img').onerror = null;

    $('zoom-tip').hidden = true;
    $('now-strip').classList.remove('wipe');
    resetZoom();
    $('photo-error').hidden = true;
    $('photo-skip').disabled = false;
    $('hint-btn').hidden = true;
    $('hint-btn').disabled = false;
    const authorCredit = photo.author1970 ? ' · ' + photo.author1970 : '';
    $('credit-guess').textContent = photo.unavailable ? '' : 'Photographie de 1970' + authorCredit + ' · Bibliothèque historique de la Ville de Paris';
    const onError = () => {
      if (current() !== photo || document.body.dataset.state !== 'guess') return;
      stopTimers();
      clearProtectedPhoto();
      img.hidden = true;
      stage.classList.add('photo-failed');
      $('photo-enlarge').disabled = true;
      if ($('photo-dialog').open) closePhotoDialog(false);
      $('photo-error').hidden = false;
      $('photo-error-message').textContent = photo.unavailable ? 'Cette photo ne figure plus au catalogue.' : 'La photo n’a pas pu se charger.';
      $('photo-retry').hidden = !!photo.unavailable;
      updateAction();
    };
    clearTimeout(game.loadId);
    img.onload = () => {
      if (current() !== photo || document.body.dataset.state !== 'guess') return;
      clearTimeout(game.loadId);
      img.hidden = false;
      img.classList.add('ready');
      stage.classList.remove('photo-failed');
      stage.classList.add('loaded');
      $('photo-enlarge').disabled = false;
      $('photo-error').hidden = true;
      $('hint-btn').hidden = !(photo.hasHint ?? photo.after) || blink;
      stage.classList.toggle('zoomable', !nozoom);
      showZoomTip();
      renderHint();
      if (!$('hint-btn').hidden && game.hintOpen && game.hintCost) unlockHint(game.hintCost);
      if (blink) {
        const ends = Date.now() + 3000;
        blinkId = setTimeout(() => stage.classList.add('blinked'), Math.max(0, (progress?.blinkEnds ?? ends) - Date.now()));
        game.blinkEnds = progress?.blinkEnds ?? ends;
        persistProgress();
      }
      if (game.guess) showGuess();
      updateAction();
      startTimer();
    };
    img.onerror = onError;
    if (photo.unavailable) {
      onError();
    } else if (game.verified) {
      const request = protectedPhotoRequest = new AbortController();
      game.loadId = setTimeout(onError, 12000);
      fetchRoundPhoto(game.verified.token, game.index + 1, request.signal).then((image) => {
        if (request.signal.aborted || current() !== photo || document.body.dataset.state !== 'guess') return;
        protectedPhotoUrl = URL.createObjectURL(image);
        img.src = protectedPhotoUrl;
      }).catch(() => { if (!request.signal.aborted) onError(); });
    } else {
      game.loadId = setTimeout(onError, 12000);
      img.src = imageUrl(photo.before, photoWidth());
    }
    updateAction();
    persistProgress();
    const next = game.photos[game.index + 1];
    if (next?.before) preload(next.before, photoWidth());
    if (photo.after) preload(photo.after, photoWidth());
    $('mode-label').focus({ preventScroll: true });
  }
  /** Le bouton ne bouge jamais : grisé, il dit quoi faire ; actif, il valide. */
  function setAction(label, enabled) {
    const button = $('action-btn');
    const instruction = $('dock-instruction');
    const text = enabled ? game.validateLabel || 'Valider' : label;
    button.disabled = !enabled;
    if (button.textContent !== text) button.textContent = text;
    if (instruction.textContent !== label) instruction.textContent = enabled ? '' : label;
  }
  function updateAction() {
    const stage = $('stage');
    if (game.verified?.pending) setAction('Validation du repère…', false);
    else if (!mapReady) setAction(mapFailed ? 'Plan indisponible' : 'Chargement du plan…', false);
    else if (!stage.classList.contains('loaded')) {
      setAction(stage.classList.contains('photo-failed') ? 'Photo indisponible' : 'Chargement de la photo…', false);
    } else {
      setAction(roundIsMission() ? 'Choisissez un carré sur le plan' : 'Posez votre repère sur le plan', !!game.guess);
    }
  }
  function placeGuess(lngLat) {
    if (document.body.dataset.state !== 'guess' || reviewIndex !== null || game.verified?.pending || !mapReady || !$('stage').classList.contains('loaded')) return;
    const guess = { lat: lngLat.lat, lon: lngLat.lng };
    const square = roundIsMission() && pickedSquare(guess);
    if (roundIsMission() && !square) {
      toast('Sélectionnez un carré du concours sur le plan.');
      return;
    }
    game.guess = square ? squareCenter(square) : guess;
    sound.play('pin');
    showGuess();
    updateAction();
    persistProgress();
  }
  function showGuess() {
    if (reviewIndex !== null) return;
    const bounds = roundIsMission() && pickedSquare(game.guess);
    if (bounds) {
      setActiveSquares([squareFeature(bounds, 'guess')]);
      return;
    }
    const { lon, lat } = game.guess;
    if (game.guessMarker) {
      game.guessMarker.setLngLat([lon, lat]);
      return;
    }
    game.guessMarker = addPin('guess', game.guess, { draggable: true });
    game.guessMarker.on('dragend', () => {
      const position = game.guessMarker.getLngLat();
      game.guess = { lat: position.lat, lon: position.lng };
      sound.play('pin');
      persistProgress();
    });
  }
  function hintBandAxis() {
    const photo = $('photo');
    return photo.naturalWidth >= photo.naturalHeight ? 'x' : 'y';
  }
  function showHintFrame(region) {
    hintFrameRegion = region;
    const frame = $('hint-frame');
    frame.hidden = !region;
    if (region) layoutHintArea(frame, hintBounds(region));
  }
  function canSelectHint() {
    const button = $('hint-btn');
    return !game.hintCost && !button.hidden && !button.disabled && !game.verified?.pending
      && document.body.dataset.state === 'guess';
  }
  function setHintSelection(region) {
    hintSelection = region;
    showHintFrame(region);
    $('stage').classList.toggle('selecting-hint', !!region);
    const status = $('hint-text');
    status.hidden = !region;
    if (region) {
      const vertical = hintBandAxis() === 'x';
      status.textContent = hoverQuery.matches
        ? (vertical ? 'Déplacez la bande de gauche à droite, puis cliquez.' : 'Déplacez la bande de haut en bas, puis cliquez.')
        : (vertical ? 'Touchez la colonne à révéler.' : 'Touchez la hauteur à révéler.');
      const arrows = vertical ? 'gauche et droite' : 'haut et bas';
      $('photo-viewport').setAttribute('aria-description', 'Déplacez la bande avec les flèches ' + arrows + '. Entrée pour révéler, Échap pour annuler.');
    } else $('photo-viewport').removeAttribute('aria-description');
    renderHint();
  }
  function updateHintSelection(event) {
    const photo = $('photo');
    const box = photo.getBoundingClientRect();
    const scale = box.width / photo.offsetWidth;
    const x = ((event.clientX - box.left) / scale - photo.clientLeft) / photo.clientWidth * 100;
    const y = ((event.clientY - box.top) / scale - photo.clientTop) / photo.clientHeight * 100;
    if (!(x >= 0 && x <= 100 && y >= 0 && y <= 100)) return false;
    const axis = hintBandAxis();
    hintSelection = hintBandAt(axis, axis === 'x' ? x : y);
    showHintFrame(hintSelection);
    return true;
  }
  function revealHintSelection() {
    const region = hintSelection;
    setHintSelection(null);
    sound.play('hint');
    unlockHint(HINT_PEEK_COST, region);
  }
  function renderHint() {
    const open = game.hintReady && game.hintOpen;
    const full = game.hintCost === HINT_FULL_COST;
    const button = $('hint-btn');
    button.setAttribute('aria-expanded', String(open || !!hintSelection));
    $('hint-label').textContent = hintSelection ? 'Annuler le choix'
      : game.hintCost ? (open ? 'Masquer l’indice' : 'Réafficher l’indice') : 'Bande d’aujourd’hui';
    $('hint-price').hidden = game.hintCost > 0 || !!hintSelection;
    $('hint-full-btn').hidden = button.hidden || game.hintCost !== HINT_PEEK_COST;
    $('stage').classList.toggle('hint-full', open && full);
    $('now-strip').hidden = !open;
    $('hint-year').hidden = !open;
    $('hint-year').textContent = full ? 'Aujourd’hui · photo entière' : 'Aujourd’hui';
    $('mount-era').textContent = open && full ? 'Paris · Aujourd’hui' : 'Paris · 1970';
    layoutMount();
    if (open) layoutStrip();
  }
  /** Une photo indisponible ne peut pas déclencher une nouvelle pénalité. */
  function unlockHint(cost, region = game.hintRegion) {
    const photo = current();
    const button = $('hint-btn');
    if (document.body.dataset.state !== 'guess' || button.disabled || button.hidden || game.verified?.pending || !(photo.hasHint ?? photo.after)) return;
    const upgrade = $('hint-full-btn');
    const strip = $('now-strip');
    const status = $('hint-text');
    const returnFocus = cost === HINT_FULL_COST && document.activeElement === upgrade;
    const apply = () => {
      game.hintCost = Math.max(game.hintCost, cost);
      game.hintRegion = region;
      game.hintReady = true;
      game.hintOpen = true;
      button.disabled = false;
      upgrade.disabled = false;
      status.hidden = true;
      showHintFrame(null);
      renderHint();
      strip.classList.remove('wipe');
      void strip.offsetWidth;
      strip.classList.add('wipe');
      if (returnFocus) button.focus({ preventScroll: true });
      persistProgress();
    };
    if (game.hintReady && (!game.verified || cost <= game.hintCost)) {
      apply();
      return;
    }

    button.disabled = true;
    upgrade.disabled = true;
    showHintFrame(cost === HINT_PEEK_COST ? region : null);
    const img = $('now-img');
    const settle = (ready) => {
      protectedHintRequest?.abort();
      protectedHintRequest = null;
      clearTimeout(game.hintLoadId);
      img.onload = null;
      img.onerror = null;
      if (current() !== photo || document.body.dataset.state !== 'guess') return;
      if (ready) {
        apply();
        return;
      }
      if (game.verified) game.hintReady = false;
      game.hintOpen = false;
      button.disabled = false;
      upgrade.disabled = false;
      showHintFrame(null);
      status.hidden = false;
      status.textContent = game.verified ? 'Impossible d’afficher l’indice. Réessayez.'
        : 'Photo d’aujourd’hui indisponible. Aucun point supplémentaire déduit.';
      renderHint();
      persistProgress();
    };
    game.hintLoadId = setTimeout(() => settle(false), 8000);
    img.onload = () => settle(true);
    img.onerror = () => settle(false);
    if (game.verified) {
      const request = protectedHintRequest = new AbortController();
      const token = game.verified.token;
      const number = game.index + 1;
      fetchRoundHint(token, number, cost, region, request.signal).then((result) => {
        if (request.signal.aborted || current() !== photo || document.body.dataset.state !== 'guess') return;
        cost = result.cost;
        region = result.region;
        game.hintCost = cost;
        game.hintRegion = region;
        if (protectedHintUrl) URL.revokeObjectURL(protectedHintUrl);
        protectedHintUrl = URL.createObjectURL(result.image);
        img.src = protectedHintUrl;
      }).catch(() => { if (!request.signal.aborted) settle(false); });
    } else img.src = imageUrl(photo.after, photoWidth());
  }
  function useHint() {
    if (hintSelection) return setHintSelection(null);
    if (canSelectHint()) {
      hideZoomTip();
      if (dockOpen && !dockPinned) setDockOpen(false);
      resetZoom();
      setHintSelection(defaultHintRegion());
      $('photo-viewport').focus({ preventScroll: true });
      return;
    }
    if (!game.hintReady) {
      if (game.hintCost) unlockHint(game.hintCost);
      return;
    }
    game.hintOpen = !game.hintOpen;
    renderHint();
    persistProgress();
  }

  /** Le cadre de diapositive suit l'image, quelle que soit sa taille affichée. */
  function layoutMount() {
    const photo = $('photo');
    const mount = $('mount');
    if (!photo.clientWidth) return;
    Object.assign(mount.style, {
      left: photo.offsetLeft + 'px',
      width: photo.offsetWidth + 'px',
      top: photo.offsetTop + photo.clientTop + photo.clientHeight + 'px',
    });
  }
  function layoutHintArea(element, bounds) {
    const photo = $('photo');
    const x = photo.clientWidth * bounds.x / 100;
    const y = photo.clientHeight * bounds.y / 100;
    const w = photo.clientWidth * bounds.w / 100;
    const h = photo.clientHeight * bounds.h / 100;
    Object.assign(element.style, {
      left: photo.offsetLeft + photo.clientLeft + x + 'px', top: photo.offsetTop + photo.clientTop + y + 'px',
      width: w + 'px', height: h + 'px',
    });
    return { x, y, w, h };
  }
  function layoutStrip() {
    const photo = $('photo');
    const bounds = game.hintCost === HINT_FULL_COST ? { x: 0, y: 0, w: 100, h: 100 }
      : hintBounds(game.hintRegion, game.stripX * 100);
    const { x, y, w, h } = layoutHintArea($('now-strip'), bounds);
    Object.assign($('hint-year').style, {
      left: photo.offsetLeft + photo.clientLeft + photo.clientWidth - 8 + 'px',
      top: photo.offsetTop + photo.clientTop + 8 + 'px',
    });
    Object.assign($('now-img').style, {
      left: (game.verified ? 0 : -x) + 'px', top: (game.verified ? 0 : -y) + 'px',
      width: (game.verified ? w : photo.clientWidth) + 'px', height: (game.verified ? h : photo.clientHeight) + 'px',
    });
  }

  function renderHud() {
    const displayed = reviewIndex ?? game.index;
    $('hud-round').textContent = (displayed + 1) + '/' + ROUNDS;
    $('hud-score').textContent = fmtInt.format(total());
    progressButtons.forEach((button, index) => {
      const round = game.rounds[index];
      const currentRound = index === game.index;
      const number = index + 1;
      const label = index === displayed ? 'Manche ' + number + (round ? ', résultat' : ' en cours')
        : currentRound ? 'Revenir à la manche ' + number
          : round ? 'Revoir la manche ' + number : 'Manche ' + number + ' à venir';
      button.className = round ? 't' + tier(round) : currentRound ? 'now' : '';
      button.disabled = index === displayed || (!round && !currentRound);
      if (index === displayed) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
      button.setAttribute('aria-label', label);
      button.title = label;
    });
  }

  // ---------- Chrono et mode Éclair ----------
  function startTimer() {
    const seconds = game.settings?.timer;
    if (!seconds || timerId || !mapReady || !$('stage').classList.contains('loaded')) return;
    const wrap = $('hud-timer-wrap');
    wrap.hidden = false;
    if (!game.deadline) {
      game.deadline = Date.now() + seconds * 1000;
      persistProgress();
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((game.deadline - Date.now()) / 1000));
      $('hud-timer').textContent = left;
      wrap.classList.toggle('low', left <= 10);
      if (left === 0) validate(true);
    };
    timerId = setInterval(tick, 250);
    tick();
  }
  function stopTimers() {
    clearInterval(timerId);
    clearTimeout(blinkId);
    clearTimeout(game.loadId);
    clearTimeout(game.hintLoadId);
    if (hintSelection) setHintSelection(null);
    else showHintFrame(null);
    timerId = null;
    blinkId = null;
  }

  // ---------- Validation et révélation ----------
  function validate(timeUp) {
    if (document.body.dataset.state !== 'guess' || (reviewIndex !== null && !timeUp)) return;
    if (!game.guess && !timeUp) return;
    recordRound(timeUp ? 'time' : '');
  }
  function recordRound(reason) {
    if (document.body.dataset.state !== 'guess') return;
    if (game.verified) return recordVerifiedRound(reason);
    const lockName = STORE_KEY + ':' + game.date;
    const expectedPhoto = current();
    const record = () => {
      if (document.body.dataset.state !== 'guess' || current() !== expectedPhoto) return;
      if (isDaily() && syncDaily()) return;
      commitRound(reason);
    };
    if (isDaily() && navigator.locks?.request) navigator.locks.request(lockName, record).catch(record);
    else record();
  }
  async function recordVerifiedRound(reason) {
    const attempt = game.verified;
    if (attempt.pending) return;
    const index = game.index;
    attempt.pending = true;
    $('photo-skip').disabled = true;
    updateAction();
    try {
      const state = await sendGuess(attempt.token, index + 1, reason === 'photo' ? null : game.guess, reason);
      if (game.verified !== attempt) return;
      if (state.rounds.length !== index + 1) return startVerifiedGame(attempt.key, attempt.token, state);
      stopTimers();
      applyVerifiedState(state);
      persistProgress(false);
      reveal();
    } catch {
      if (game.verified === attempt) toast('Validation indisponible. Réessayez.');
    } finally {
      attempt.pending = false;
      if (game.verified === attempt && document.body.dataset.state === 'guess') {
        $('photo-skip').disabled = false;
        updateAction();
      }
    }
  }
  function syncDaily() {
    const saved = load()?.days?.[game.date];
    if (!saved || saved.rounds.length <= game.rounds.length) return false;
    startDaily(game.date);
    toast('Votre partie a été avancée dans un autre onglet.');
    return true;
  }
  function commitRound(reason) {
    stopTimers();
    const photo = current();
    const guess = reason === 'photo' ? null : game.guess;
    const d = guess ? (photo.bounds ? distanceToSquare(guess, photo.bounds) : distanceMetres(guess, photo)) : null;
    const maximum = photo.bounds && d > 0 ? MAX_POINTS - 1 : MAX_POINTS;
    const pts = Math.max(0, Math.min(maximum, pointsFor(d)) - game.hintCost);
    const round = {
      id: photo.id,
      d: d == null ? null : Math.round(d),
      pts,
      hint: game.hintCost > 0,
      hintCost: game.hintCost,
      reason,
      guess,
    };
    game.rounds.push(round);
    persistProgress(false);
    reveal();
  }
  function reveal() {
    clearProtectedPhoto();
    setState('reveal');
    showRoundResult(game.index, true);
    const level = tier(game.rounds[game.index]);
    sound.play(level === 5 ? 'perfect' : level >= 3 ? 'close' : 'reveal');
  }
  function revealedRoundIndex() {
    return reviewIndex ?? (document.body.dataset.state === 'reveal' ? game.index : null);
  }
  function showRoundResult(index, animate = false) {
    const photo = game.photos[index];
    const round = game.rounds[index];
    renderHud();
    setLabelsHidden(false);
    mountMap('slot-result');
    const mission = !!photo.bounds;
    const hit = mission && round.guess && squareContains(photo.bounds, round.guess);
    clearMap();
    $('slot-result').hidden = !!photo.unavailable;
    $('res-links').hidden = !!photo.unavailable || mission;
    $('res-links').open = false;
    $('res-go').hidden = !!photo.unavailable || mission;
    $('res-full').hidden = !!photo.unavailable || mission;
    game.revealFit = null;
    if (!photo.unavailable) {
      const guessed = round.guess;
      const truth = mission ? squareCenter(photo.bounds) : photo;
      if (mission) {
        const selected = pickedSquare(guessed);
        if (guessed && !hit) setLines([[guessed, nearestPointInSquare(guessed, photo.bounds)]]);
        setActiveSquares([
          ...(selected && !hit ? [squareFeature(selected, 'guess')] : []),
          squareFeature(photo.bounds, 'answer'),
        ]);
      } else {
        if (guessed) {
          setLines([[guessed, truth]]);
          addPin('guess', guessed, { label: 'Vous' });
        }
        addPin('truth', truth, { label: '1970', pulse: true });
      }
      game.revealFit = (duration) => {
        if (revealedRoundIndex() === index && game.photos[index] === photo) {
          fitTo(guessed ? [guessed, truth] : [truth], mission ? 15.8 : guessed ? 17 : 15.5, { duration });
        }
      };
      const fitRound = game.revealFit;
      setTimeout(() => fitRound(), 60);
    }

    $('res-kicker').textContent = 'Manche ' + (index + 1) + ' / ' + ROUNDS + (photo.arr ? ' · ' + arrLabel(photo.arr) + ' arrondissement' : '');
    $('res-place').textContent = photo.unavailable ? 'Photo retirée' : photoTitle(photo);
    const headline = $('res-headline');
    headline.hidden = round.d != null;
    headline.textContent = round.reason === 'photo' ? 'Photo indisponible · manche passée.'
      : mission ? 'Temps écoulé · aucun carré choisi.' : 'Temps écoulé · aucun repère posé.';

    cancelAnimationFrame(sweepId);
    $('result-photo').hidden = !!photo.unavailable || mission;
    $('mission-reveal').hidden = !mission;
    if (mission) {
      showComparison($('mission-compare'), photo, 'mission-photo');
      $('mission-credit').textContent = archiveCredit(photo);
      $('mission-source').href = photo.source;
    } else if (!photo.unavailable) {
      fillGoMenu($('res-go'), photo);
      showComparison($('compare'), photo, 'cmp-before', 'cmp-after', 'range');
      if (animate) sweepCompare();
      else resultSplit(50);
      renderCredits(photo);
    }

    $('sc-distance-label').textContent = mission ? 'Carré' : 'Distance';
    $('sc-distance').textContent = hit ? 'Trouvé' : formatDistance(round.d);
    $('sc-walk').textContent = mission ? (round.d != null && !hit ? 'du carré' : '') : walkLabel(round.d);
    const stamp = $('sc-stamp');
    stamp.textContent = round.reason === 'photo' ? 'Manche passée' : round.d == null ? 'Temps écoulé'
      : mission ? (hit ? 'Carré trouvé' : 'Hors du carré') : STAMP[tier(round)];
    stamp.className = 'stamp t' + (round.d == null ? 0 : tier(round));
    void stamp.offsetWidth;
    stamp.classList.add('in');
    countUp($('sc-points'), round.pts, (v) => fmtInt.format(Math.round(v)), animate ? 900 : 0);
    $('sc-points-max').textContent = round.hintCost ? '−' + fmtInt.format(round.hintCost) + ' pts d’indice' : '/ 5 000';
    $('sc-total').textContent = fmtInt.format(total());
    $('sc-total-max').textContent = '/ ' + fmtInt.format(game.rounds.length * MAX_POINTS);
    renderInsight('round', index);
    const last = game.index === ROUNDS - 1;
    $('next-btn').textContent = reviewIndex === null ? (last ? 'Voir mon parcours' : 'Manche suivante')
      : 'Revenir à la manche ' + (game.index + 1);
    $('res-place').focus({ preventScroll: true });
    window.scrollTo(0, 0);
    document.querySelector('.result').scrollTop = 0;
  }
  function browseRound(index) {
    const state = document.body.dataset.state;
    if ((state !== 'guess' && state !== 'reveal') || game.verified?.pending || index === reviewIndex) return;
    if (index === game.index) return returnToCurrentRound();
    if (!game.rounds[index]) return;
    if (reviewIndex === null && state === 'guess') {
      map.stop();
      heldBounds = null;
      reviewCamera = { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), padding: map.getPadding() };
    }
    setRoundReview(index);
    showRoundResult(index);
  }
  function returnToCurrentRound() {
    if (reviewIndex === null) return;
    setRoundReview(null);
    if (document.body.dataset.state === 'reveal') return showRoundResult(game.index);
    map.stop();
    clearMap();
    game.guessMarker = null;
    mountMap('slot-dock');
    setLabelsHidden(game.settings.modes.nolabels);
    setContestGrid(roundIsMission());
    if (game.guess) showGuess();
    map.resize();
    if (reviewCamera) map.jumpTo(reviewCamera);
    reviewCamera = null;
    renderHud();
    $('mode-label').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function next() {
    if (reviewIndex !== null) return returnToCurrentRound();
    if (document.body.dataset.state !== 'reveal') return;
    if (game.index === ROUNDS - 1) return finish(false);
    game.index++;
    startRound();
  }

  function photoTitle(photo) {
    return photo.bounds ? 'Carré n° ' + photo.squareName : capitalise(photo.place || 'Paris');
  }
  function archiveCredit(photo) {
    return '1970 · ' + photo.author1970 + ' · Bibliothèque historique de la Ville de Paris'
      + (photo.callNumber ? ' · ' + photo.callNumber : '');
  }
  /** Les crédits : un résumé lisible fermé, le détail complet ouvert. */
  function renderCredits(photo) {
    const today = photo.author || 'Contributeur anonyme';
    $('res-credits-sum').textContent = photo.author1970 + ' · ' + today;
    $('res-credits').innerHTML = '<div class="credit-row"><span class="credit-era">1970</span><div><b>' + esc(photo.author1970) + '</b>'
      + '<small>Bibliothèque historique de la Ville de Paris' + (photo.callNumber ? ' · <span class="cote">' + esc(photo.callNumber) + '</span>' : '') + '</small></div></div>'
      + '<div class="credit-row"><span class="credit-era now">Aujourd’hui</span><div><b>' + esc(today) + '</b>'
      + '<small>Observatoire photo participatif des paysages parisiens</small></div></div>'
      + '<a class="credit-link" href="' + esc(FICHE_URL + encodeURIComponent(photo.id)) + '" target="_blank" rel="noopener">Voir la fiche de l’Observatoire ↗</a>';
  }

  // ---------- Y aller ----------
  function fillGoMenu(details, photo) {
    const point = photo.bounds ? squareCenter(photo.bounds) : photo;
    const ll = point.lat + ',' + point.lon;
    const name = encodeURIComponent(photoTitle(photo));
    const links = [
      ['Voir sur Google Maps', 'https://www.google.com/maps/search/?api=1&query=' + ll],
      ['À pied avec Plans', 'https://maps.apple.com/?daddr=' + ll + '&dirflg=w&q=' + name],
      ['À pied avec Google Maps', 'https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=' + ll],
      ['À pied avec Citymapper', 'https://citymapper.com/directions?endcoord=' + ll + '&endname=' + name],
    ];
    details.open = false;
    details.querySelector('.go-list').innerHTML = links
      .map(([label, href]) => '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + label + ' ↗</a>').join('');
  }

  // ---------- Fin ----------
  function roundProgress() {
    const { guess, hintCost, hintOpen, stripX, hintRegion, deadline, blinkEnds } = game;
    return { guess, hintCost, hintOpen, stripX, hintRegion, deadline, blinkEnds };
  }
  function persistProgress(inProgress = true) {
    if (game.verified) {
      const { key, token } = game.verified;
      const saved = savedAttempt(key);
      if (saved && (saved.token !== token || (saved.rounds?.length ?? 0) > game.rounds.length)) return;
      const rounds = game.rounds.map(({ pts, d }) => ({ pts, d }));
      const progress = inProgress ? { ...roundProgress(), index: game.index } : null;
      rememberAttempt(key, { token, rounds, progress });
      return;
    }
    const latest = load() ?? store;
    const record = {
      ids: game.photos.map(({ id }) => id),
      rounds: game.rounds,
      progress: inProgress ? roundProgress() : null,
    };
    if (isDaily()) {
      const days = latest.days ?? store.days;
      if ((days[game.date]?.rounds.length ?? 0) > game.rounds.length) return;
      save({ days: { ...days, [game.date]: record } });
    } else {
      save({ [stateSlot()]: { ...record, key: playKey(), settings: game.settings } });
    }
  }
  function finish(replay) {
    if (!replay) {
      sound.play('finish');
      track('Partie terminée', kindLabel());
    }
    stopTimers();
    const sum = total();
    const latest = load() ?? store;
    const changes = { best: Math.max(latest.best ?? store.best, sum) };
    if (!isDaily()) {
      if (!replay) changes.seen = (latest.seen ?? store.seen).concat(game.rounds.map((r) => r.id).filter(Boolean)).slice(-600);
      if (!game.verified) changes[stateSlot()] = null;
    }
    save(changes);
    setState('end');
    $('mode-label').textContent = modeLabel();
    setLabelsHidden(false);
    mountMap('slot-end');
    clearMap();
    renderAtlas();

    $('end-kicker').textContent = modeLabel();
    $('end-title').textContent = verdict(sum);
    countUp($('end-score'), sum, (v) => fmtInt.format(Math.round(v)), 1100);
    const bar = $('end-bar').firstElementChild;
    bar.style.width = '0%';
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = (sum / (ROUNDS * MAX_POINTS) * 100) + '%'; }));
    renderEndStats();
    renderRanking(game.verified?.comparison, sum);
    const vs = $('end-versus');
    if (game.opponent != null) {
      const diff = sum - game.opponent;
      vs.textContent = 'Votre ami·e : ' + fmtInt.format(game.opponent) + ' pts. ' + (diff > 0 ? 'Vous gagnez de ' + fmtInt.format(diff) + ' pts.' : diff < 0 ? 'Il vous manque ' + fmtInt.format(-diff) + ' pts.' : 'Égalité parfaite.');
      vs.hidden = false;
    } else {
      vs.hidden = true;
    }
    $('end-note').textContent = isDaily() && game.date === parisDate() ? 'Prochaine partie du jour dans ' + untilParisMidnight() + '.' : '';
    renderEndInvite(game.photos.find((photo) => photo.bounds));
    const withdrawn = game.photos.some((photo) => photo.unavailable);
    $('defi-btn').hidden = withdrawn;
    $('share-btn').hidden = withdrawn && !isDaily();
    $('share-fallback').hidden = true;
    $('end-title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function renderInsight(prefix, index) {
    const stats = game.verified?.comparison?.rounds?.[index];
    const photo = game.photos[index];
    const fact = photo.bounds || photo.unavailable ? '' : roundFact(game.rounds, index, stats);
    $(prefix + '-insight').hidden = !fact;
    $(prefix + '-fact').textContent = fact;
    drawDistribution($(prefix + '-chart'), stats, game.rounds[index].pts, MAX_POINTS);
  }

  function renderRanking(comparison, sum) {
    $('ranking').hidden = !comparison?.distribution;
    $('end-bar').hidden = !$('ranking').hidden;
    drawDistribution($('end-chart'), comparison, sum, ROUNDS * MAX_POINTS);
    if ($('ranking').hidden) return;
    const { average, rounds } = comparison;
    $('ranking-top').textContent = rankingSummary(comparison);
    $('ranking-average').textContent = fmtInt.format(average) + ' pts';
    const gap = sum - average;
    $('ranking-gap').textContent = gap ? (gap > 0 ? '+' : '−') + fmtInt.format(Math.abs(gap)) + ' pts' : '';
    const highlight = bestRound(game.rounds, rounds);
    const best = $('ranking-best');
    best.hidden = !highlight;
    if (!highlight) return;
    const { index } = highlight;
    best.textContent = 'Manche ' + (index + 1) + ' · +' + fmtInt.format(highlight.gap) + ' pts sur la moyenne';
    best.onclick = () => {
      selectRecap(index, true);
      recapButtons[index].focus({ preventScroll: true });
      $('recap-detail').scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
    };
  }

  function renderEndStats() {
    const scored = game.rounds.filter((r) => r.d != null);
    const stats = [];
    if (scored.length) stats.push([formatDistance(Math.min(...scored.map((r) => r.d))), 'au plus près']);
    const best = Math.max(...game.rounds.map((r) => r.pts));
    stats.push([fmtInt.format(best) + ' pts', 'meilleure manche']);
    const perfect = game.rounds.filter((r) => tier(r) === 5).length;
    if (perfect) stats.push([String(perfect), 'dans le mille']);
    $('end-stats').innerHTML = stats.map(([v, k]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('');
  }

  let selectedRecap = 0;
  let recapFocused = false;
  let atlasPoints = [];
  let atlasPaths = [];
  let recapButtons = [];
  let atlasButtons = [];
  function fitAtlas(duration) {
    if (!atlasPoints.length) return;
    const photo = recapFocused && game.photos[selectedRecap];
    if (!photo || photo.unavailable) {
      fitTo(atlasPoints, 15, { duration, reserveZoom: true });
      return;
    }
    let points = [photo];
    if (photo.bounds) {
      const [west, south, east, north] = photo.bounds;
      points = [{ lon: west, lat: south }, { lon: east, lat: north }];
    }
    const { guess } = game.rounds[selectedRecap];
    if (guess) points.push(guess);
    fitTo(points, 17.5, { duration, reserveZoom: true });
  }

  function renderAtlas() {
    const list = $('end-rounds');
    list.replaceChildren();
    recapButtons = [];
    atlasButtons = [];
    atlasPoints = [];
    atlasPaths = [];
    game.rounds.forEach((round, index) => {
      const photo = game.photos[index];
      const title = photo.unavailable ? 'Photo retirée' : photoTitle(photo);
      const item = document.createElement('li');
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 't' + tier(round);
      control.innerHTML = (photo.unavailable ? '<span class="recap-thumb"></span>' : '<img class="recap-thumb" alt="" src="' + esc(imageUrl(photo.before, 240)) + '">')
        + '<span class="recap-meta"><b>' + (index + 1) + '</b> <span>' + fmtInt.format(round.pts) + '<small> pts</small></span></span>';
      control.setAttribute('aria-label', 'Manche ' + (index + 1) + ' ' + fmtInt.format(round.pts) + ' pts : ' + title);
      control.addEventListener('click', () => selectRecap(index, true));
      item.append(control);
      list.append(item);
      recapButtons[index] = control;
      if (photo.unavailable) return;

      const point = photo.bounds ? squareCenter(photo.bounds) : photo;
      atlasPoints.push(point);
      if (round.guess) {
        atlasPoints.push(round.guess);
        atlasPaths[index] = [round.guess, photo.bounds ? nearestPointInSquare(round.guess, photo.bounds) : point];
      }
      const thumbnail = document.createElement('button');
      thumbnail.type = 'button';
      thumbnail.className = 'atlas-pin';
      thumbnail.setAttribute('aria-label', 'Voir la manche ' + (index + 1) + ' : ' + title);
      const image = new Image();
      image.alt = '';
      image.addEventListener('error', () => { image.hidden = true; });
      image.src = imageUrl(photo.before, 240);
      const number = document.createElement('span');
      number.textContent = index + 1;
      thumbnail.append(image, number);
      thumbnail.addEventListener('click', () => selectRecap(index, true));
      const marker = new maplibregl.Marker({ element: thumbnail, anchor: 'bottom' })
        .setLngLat([point.lon, point.lat]).addTo(map);
      markers.push(marker);
      atlasButtons[index] = thumbnail;
    });
    const first = game.photos.findIndex((photo) => !photo.unavailable);
    selectRecap(first < 0 ? 0 : first);
    $('slot-end').hidden = !atlasPoints.length;
    if (atlasPoints.length) setTimeout(() => {
      if (document.body.dataset.state === 'end' && !recapFocused) fitAtlas();
    }, 60);
  }

  function selectRecap(index, focusMap = false) {
    selectedRecap = index;
    recapFocused = focusMap;
    const photo = game.photos[index];
    const round = game.rounds[index];
    recapButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    atlasButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    setLines(atlasPaths, index);
    $('recap-title').textContent = photo.unavailable ? 'Photo retirée' : photoTitle(photo);
    let distance = '';
    if (round.d != null) {
      if (photo.bounds && round.guess && squareContains(photo.bounds, round.guess)) distance = ' · Carré trouvé';
      else distance = ' · À ' + formatDistance(round.d) + (photo.bounds ? ' du carré' : ' du lieu');
    }
    const comparison = game.verified?.comparison;
    const standing = comparison?.rounds?.[index];
    $('recap-result').textContent = fmtInt.format(round.pts) + ' pts' + distance;
    $('recap-ranking').hidden = !standing;
    if (standing) $('recap-ranking').textContent = peerStats(standing);
    if (standing && focusMap) renderInsight('recap', index);
    else $('recap-insight').hidden = true;
    $('recap-view').hidden = !!photo.unavailable;
    $('recap-go').hidden = !!photo.unavailable;
    $('recap-source').hidden = !!photo.unavailable;
    if (!photo.unavailable) {
      $('recap-view').textContent = photo.bounds ? 'Voir la photo de 1970' : 'Comparer les photos';
      fillGoMenu($('recap-go'), photo);
      $('recap-source').textContent = photo.bounds ? 'Archive BHVP ↗' : 'Fiche de l’Observatoire ↗';
      $('recap-source').href = photo.source || FICHE_URL + encodeURIComponent(photo.id);
    }
    const areas = [];
    const mission = game.photos.find((entry) => entry.bounds);
    if (mission) areas.push(squareFeature(mission.bounds, 'answer'));
    setActiveSquares(areas);
    if (focusMap) {
      fitAtlas(850);
      if (atlasPoints.length && matchMedia('(max-width: 820px) and (orientation: portrait)').matches) {
        $('slot-end').scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
      }
    }
  }

  function renderEndInvite(mission) {
    const photo = $('cta-photo');
    photo.src = mission ? imageUrl(mission.before, 320) : '../assets/illustrations/onboarding-cadrer.png';
    photo.hidden = false;
    photo.onerror = () => { photo.hidden = true; };
    photo.classList.toggle('cta-archive', !!mission);
    $('cta-kicker').textContent = mission ? 'Votre mission terrain' : 'De la carte au terrain';
    $('cta-title').textContent = mission ? 'À vous de refaire cette photo' : 'Refaites une photo de 1970';
    $('cta-text').textContent = mission ? 'Sur place, retrouvez le point de vue dans le ' + photoTitle(mission).toLowerCase()
      + '. Paris GO superpose la photo de 1970 à votre viseur.' : 'Sur place, Paris GO superpose la photo d’archive à votre viseur pour retrouver le même cadrage.';
    $('cta-link').textContent = mission ? 'Découvrir l’application Paris GO' : 'Voir le viseur en action';
  }

  // ---------- Partage et défis ----------
  const MODE_CODES = { blink: 'e', mono: 'n', nozoom: 'l', nolabels: 's' };
  function challengeUrl(photos, settings, score) {
    const params = new URLSearchParams();
    params.set('defi', photos.slice(0, ROUNDS).map((p) => p.id).join('.'));
    const codes = Object.entries(MODE_CODES).filter(([k]) => settings.modes[k]).map(([, c]) => c).join('');
    if (codes) params.set('m', codes);
    if (settings.timer) params.set('t', String(settings.timer));
    if (score != null) params.set('s', String(score));
    return SITE_URL + 'play/?' + params.toString();
  }
  function parseChallenge(params) {
    const ids = (params.get('defi') || '').split('.').filter(Boolean);
    if (ids.length !== ROUNDS || new Set(ids).size !== ROUNDS) return null;
    const photos = ids.map((id) => photosById.get(id));
    if (!verifiedChallenges && photos.some((photo, index) => !photo || (photo.bounds && index !== ROUNDS - 1))) return null;
    const codes = params.get('m') || '';
    const settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    for (const [k, c] of Object.entries(MODE_CODES)) settings.modes[k] = codes.includes(c);
    const t = +params.get('t');
    settings.timer = [30, 60].includes(t) ? t : 0;
    const s = params.get('s');
    return { ids, photos, settings, opponent: s != null && /^\d+$/.test(s) && +s <= ROUNDS * MAX_POINTS ? +s : null };
  }
  async function shareOrCopy(text, url, okMessage) {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ text, url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    const message = text + '\n' + url;
    try {
      await navigator.clipboard.writeText(message);
      toast(okMessage);
    } catch {
      const field = $('share-text');
      $('share-fallback').hidden = false;
      field.value = message;
      field.focus();
      field.select();
    }
  }
  function shareScore() {
    const head = GAME_NAME + ' · ' + modeLabel();
    const ranking = rankingSummary(game.verified?.comparison);
    const scored = game.rounds.filter((r) => r.d != null);
    const best = scored.length ? Math.min(...scored.map((r) => r.d)) : null;
    const text = head + '\n' + game.rounds.map((r) => EMOJI[tier(r)]).join('') + '  ' + fmtInt.format(total()) + ' / 25 000'
      + (ranking ? '\n' + ranking : '')
      + (best != null ? '\n📍 au plus près : ' + formatDistance(best).replace(/ /g, ' ') : '');
    const url = isDaily() ? editionUrl(game.date, game.verified ? playUrl : new URL('play/', SITE_URL)).href
      : game.verified ? verifiedChallengeUrl(game.verified.shareId) : challengeUrl(game.photos, game.settings, total());
    shareOrCopy(text, url, 'Score copié, à coller où vous voulez.');
  }
  function toast(message) {
    const t = $('toast');
    t.textContent = message;
    t.hidden = false;
    clearTimeout(toast.id);
    toast.id = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // ---------- Loupe sur la photo ----------
  const zoom = { s: 1, x: 0, y: 0 };
  const pointers = new Map();
  let pinch = null;
  function applyZoom() {
    const wrap = $('photo-wrap');
    const w = wrap.clientWidth, h = wrap.clientHeight;
    zoom.s = Math.min(6, Math.max(1, zoom.s));
    zoom.x = Math.min(0, Math.max(w - w * zoom.s, zoom.x));
    zoom.y = Math.min(0, Math.max(h - h * zoom.s, zoom.y));
    wrap.style.transform = 'translate(' + zoom.x + 'px,' + zoom.y + 'px) scale(' + zoom.s + ')';
    $('stage').classList.toggle('zoomed', zoom.s > 1.01);
    const level = fmtKm.format(Math.round(zoom.s * 10) / 10) + '×';
    $('zoom-level').textContent = level;
    $('zoom-reset').setAttribute('aria-label', level + ' · Recadrer la photo');
    $('zoom-out').disabled = zoom.s <= 1.01;
    $('zoom-reset').disabled = zoom.s <= 1.01;
    $('zoom-in').disabled = zoom.s >= 5.99;
    if (zoom.s > 1.01) hideZoomTip();
  }
  /** Les zooms par bouton ou clic glissent ; la molette et les doigts suivent directement. */
  function smoothly(action) {
    const wrap = $('photo-wrap');
    if (!reducedMotion) {
      wrap.classList.add('smooth');
      clearTimeout(smoothly.id);
      smoothly.id = setTimeout(() => wrap.classList.remove('smooth'), 300);
    }
    action();
  }
  let zoomTipSeen = false;
  function showZoomTip() {
    const tip = $('zoom-tip');
    if (zoomTipSeen || game.settings?.modes.nozoom) { tip.hidden = true; return; }
    tip.textContent = hoverQuery.matches ? 'Cliquez sur la photo ou utilisez la molette pour zoomer' : 'Touchez ou pincez la photo pour zoomer';
    tip.classList.remove('gone');
    tip.hidden = false;
    clearTimeout(showZoomTip.id);
    showZoomTip.id = setTimeout(hideZoomTip, 5000);
  }
  function hideZoomTip() {
    if ($('zoom-tip').hidden) return;
    zoomTipSeen = true;
    $('zoom-tip').classList.add('gone');
    clearTimeout(showZoomTip.id);
    showZoomTip.id = setTimeout(() => { $('zoom-tip').hidden = true; }, 500);
  }
  function resetZoom() {
    zoom.s = 1; zoom.x = 0; zoom.y = 0;
    applyZoom();
  }
  function zoomAt(clientX, clientY, factor) {
    if (hintSelection || game.settings?.modes.nozoom) return;
    const wrap = $('photo-wrap');
    const stageBox = $('photo-viewport').getBoundingClientRect();
    const cx = clientX - stageBox.left - wrap.offsetLeft;
    const cy = clientY - stageBox.top - wrap.offsetTop;
    const u = (cx - zoom.x) / zoom.s;
    const v = (cy - zoom.y) / zoom.s;
    const s = Math.min(6, Math.max(1, zoom.s * factor));
    zoom.x = cx - u * s;
    zoom.y = cy - v * s;
    zoom.s = s;
    applyZoom();
  }
  function zoomCenter(factor) {
    const stageBox = $('photo-viewport').getBoundingClientRect();
    zoomAt(stageBox.left + $('photo-wrap').offsetLeft + $('photo-wrap').clientWidth / 2, stageBox.top + $('photo-wrap').offsetTop + $('photo-wrap').clientHeight / 2, factor);
  }
  const stage = $('stage');
  const photoViewport = $('photo-viewport');
  const photoDialog = $('photo-dialog');
  const enlargePhoto = $('photo-enlarge');
  const closePhoto = $('photo-close');
  enlargePhoto.addEventListener('click', () => {
    enlargePhoto.hidden = true;
    closePhoto.hidden = false;
    $('photo-dialog-title').after($('hud-timer-wrap'));
    photoDialog.append(stage);
    photoDialog.showModal();
    hideZoomTip();
    resetZoom();
    layoutPhotoOverlays();
    closePhoto.focus();
  });
  function closePhotoDialog(restoreFocus = true) {
    photoDialog.close();
    $('dock').before(stage);
    $('hud-score-wrap').before($('hud-timer-wrap'));
    closePhoto.hidden = true;
    enlargePhoto.hidden = false;
    resetZoom();
    layoutPhotoOverlays();
    if (restoreFocus) enlargePhoto.focus({ preventScroll: true });
  }
  closePhoto.addEventListener('click', () => closePhotoDialog());
  photoDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closePhotoDialog();
  });
  photoViewport.addEventListener('keydown', (event) => {
    const shift = { ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48] }[event.key];
    if (hintSelection) {
      const axis = hintBandAxis();
      const delta = shift?.[axis === 'x' ? 0 : 1];
      if (delta) {
        event.preventDefault();
        const { x, y, w, h } = hintBounds(hintSelection);
        const center = axis === 'x' ? x + w / 2 : y + h / 2;
        hintSelection = hintBandAt(axis, center - Math.sign(delta) * 6);
        showHintFrame(hintSelection);
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        revealHintSelection();
      }
      return;
    }
    if (!shift || zoom.s <= 1) return;
    event.preventDefault();
    zoom.x += shift[0];
    zoom.y += shift[1];
    applyZoom();
  });
  photoViewport.addEventListener('wheel', (e) => {
    if (document.body.dataset.state !== 'guess' || game.settings.modes.nozoom || e.ctrlKey || hintSelection) return;
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0022));
  }, { passive: false });
  /* Un clic (ou un toucher) sans glisser zoome sur le point visé, un second clic recadre :
     c'est ce que promet le curseur loupe. Glisser déplace la photo zoomée. */
  let tap = null;
  photoViewport.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    if (hintSelection) {
      if (e.isPrimary && updateHintSelection(e)) photoViewport.setPointerCapture(e.pointerId);
      return;
    }
    if (game.settings.modes.nozoom) return;
    // Au doigt, le toucher qui referme le plan ne zoome pas en plus.
    tap = pointers.size ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), closesMap: e.pointerType !== 'mouse' && dockOpen && !dockPinned && !photoDialog.open };
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    photoViewport.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
    }
  });
  photoViewport.addEventListener('pointermove', (e) => {
    if (hintSelection) {
      if (e.isPrimary) updateHintSelection(e);
      return;
    }
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    if (tap?.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap = null;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch.d);
      pinch.d = d;
    } else if (pointers.size === 1 && zoom.s > 1.01) {
      stage.classList.add('dragging');
      zoom.x += cur.x - prev.x;
      zoom.y += cur.y - prev.y;
      applyZoom();
    }
  });
  photoViewport.addEventListener('pointerup', (e) => {
    if (hintSelection) {
      if (e.isPrimary && e.button === 0 && photoViewport.hasPointerCapture(e.pointerId) && updateHintSelection(e)) revealHintSelection();
      return;
    }
    const t = tap;
    tap = null;
    if (e.button !== 0 || !t || t.id !== e.pointerId || t.closesMap || pointers.size !== 1) return;
    if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 6 || performance.now() - t.t > 500) return;
    if (document.body.dataset.state !== 'guess' || !$('stage').classList.contains('loaded')) return;
    smoothly(() => (zoom.s > 1.01 ? resetZoom() : zoomAt(e.clientX, e.clientY, 2.5)));
  });
  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!pointers.size) stage.classList.remove('dragging');
  };
  photoViewport.addEventListener('pointerup', endPointer);
  photoViewport.addEventListener('pointercancel', endPointer);
  photoViewport.addEventListener('lostpointercapture', endPointer);
  function layoutPhotoOverlays() {
    layoutMount();
    if (hintFrameRegion) layoutHintArea($('hint-frame'), hintBounds(hintFrameRegion));
    if (game.hintOpen) layoutStrip();
  }
  window.addEventListener('resize', () => { applyZoom(); layoutPhotoOverlays(); });

  // ---------- Comparateur ----------
  function showComparison(root, photo, beforeId, afterId, rangeId) {
    const loaded = new Set();
    const settled = new Set();
    root.classList.remove('compare-failed', 'compare-only-after', 'compare-only-before');
    root.classList.add('compare-loading');
    const range = rangeId && $(rangeId);
    if (range) range.disabled = true;
    const count = afterId && !photo.bounds ? 2 : 1;
    const status = root.querySelector('.compare-status');
    status.textContent = count === 1 ? 'Chargement de la photo…' : 'Chargement des photos…';
    for (const [id, key, label] of [[beforeId, 'before', 'En 1970'], [afterId, 'after', 'Aujourd’hui']]) {
      if (!id) continue;
      const img = $(id);
      clearTimeout(img.photoTimer);
      img.onload = null;
      img.onerror = null;
      img.hidden = true;
      img.removeAttribute('src');
      if (key === 'after' && count === 1) continue;
      img.alt = photo.bounds ? 'La photographie de 1970 à refaire' : label + ' : ' + photo.place;
      const settle = (ready, finished = false) => {
        if (img.onload !== onLoad || img.onerror !== onError) return;
        clearTimeout(img.photoTimer);
        // A slow request can still succeed after the loading deadline.
        if (finished) {
          img.onload = null;
          img.onerror = null;
        }
        if (ready) loaded.add(key);
        else loaded.delete(key);
        img.hidden = !ready;
        settled.add(key);
        if (settled.size !== count) return;
        root.classList.remove('compare-loading', 'compare-failed', 'compare-only-after', 'compare-only-before');
        if (range) range.disabled = count !== 2 || loaded.size !== count;
        if (loaded.size === count) {
          status.textContent = '';
          return;
        }
        root.classList.add('compare-failed');
        if (loaded.size === 1) root.classList.add(loaded.has('before') ? 'compare-only-before' : 'compare-only-after');
        status.textContent = count === 1 ? 'Photo indisponible pour le moment.'
          : loaded.size ? 'Une photo est indisponible.' : 'Photos indisponibles pour le moment.';
      };
      const onLoad = () => settle(true, true);
      const onError = () => settle(false, true);
      img.photoTimer = setTimeout(() => settle(false), 12000);
      img.onload = onLoad;
      img.onerror = onError;
      img.src = imageUrl(photo[key], photoWidth());
    }
  }
  function openViewer(photo, split) {
    if (!photo || photo.unavailable) return;
    const viewer = $('viewer');
    const compare = $('viewer-compare');
    $('viewer-title').textContent = photoTitle(photo);
    const range = $('viewer-range');
    range.hidden = !!photo.bounds;
    compare.classList.toggle('single-archive', !!photo.bounds);
    if (photo.bounds) {
      $('viewer-credit').textContent = archiveCredit(photo);
    } else {
      $('viewer-credit').textContent = '1970 · ' + photo.author1970 + ', BHVP · Aujourd’hui · ' + (photo.author || 'Contributeur anonyme') + ', Observatoire photo participatif';
      viewerSplit(split);
    }
    showComparison(compare, photo, 'viewer-before', 'viewer-after', 'viewer-range');
    if (!viewer.open) viewer.showModal();
  }
  let sweepId = 0;
  function sweepCompare() {
    cancelAnimationFrame(sweepId);
    if (reducedMotion) return resultSplit(50);
    const compare = $('compare');
    delete compare.dataset.touched;
    const start = performance.now();
    const step = (t) => {
      if (compare.dataset.touched) return;
      const k = Math.min(1, (t - start) / 900);
      resultSplit(100 - 50 * (1 - Math.pow(1 - k, 3)));
      if (k < 1) sweepId = requestAnimationFrame(step);
    };
    sweepId = requestAnimationFrame(step);
  }

  // ---------- Outils ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function capitalise(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function countUp(el, target, format, dur) {
    cancelAnimationFrame(el.countFrame);
    if (reducedMotion || !dur) { el.textContent = format(target); return; }
    const start = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - start) / dur);
      el.textContent = format(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) el.countFrame = requestAnimationFrame(step);
    };
    el.countFrame = requestAnimationFrame(step);
  }

  // ---------- Mini-carte ----------
  /* Petite dans le coin pendant qu'on regarde la photo ; à la souris elle s'agrandit au survol
     et se réduit quand on la quitte (sauf si elle est épinglée) ; au doigt, un toucher l'ouvre
     sans jamais poser de repère par accident. */
  const DOCK_KEY = 'parisgo-jeu-plan';
  const dock = $('dock');
  const hoverQuery = matchMedia('(hover: hover) and (pointer: fine)');
  const sideBySideMap = matchMedia('(min-width: 821px)');
  let dockOpen = false;
  let dockPinned = false;
  let dockCloseId = 0;
  try { dockPinned = localStorage.getItem(DOCK_KEY) === 'epingle'; } catch { /* stockage indisponible */ }
  const syncHover = () => {
    document.body.classList.toggle('can-hover', hoverQuery.matches);
    document.body.classList.toggle('no-hover', !hoverQuery.matches);
  };
  syncHover();
  hoverQuery.addEventListener('change', syncHover);

  function setDockOpen(open, { instant = false, focusMap = false } = {}) {
    clearTimeout(dockCloseId);
    const changed = open !== dockOpen;
    dockOpen = open;
    if (changed && !instant && mapReady && document.body.dataset.state === 'guess') {
      heldBounds = map.getBounds();
      clearTimeout(setDockOpen.releaseId);
      setDockOpen.releaseId = setTimeout(() => { heldBounds = null; }, open ? 360 : 260);
    }
    if (instant) dock.style.transition = 'none';
    dock.classList.toggle('open', open);
    $('dock-expand').textContent = open ? 'Réduire' : 'Agrandir';
    $('dock-expand').setAttribute('aria-expanded', String(open));
    $('dock-toggle').textContent = 'Voir la photo';
    $('dock-toggle').setAttribute('aria-expanded', String(open));
    $('dock-pin').setAttribute('aria-pressed', String(dockPinned));
    $('dock-pin').textContent = dockPinned ? 'Épinglé' : 'Épingler';
    if (instant) {
      void dock.offsetWidth;
      dock.style.transition = '';
      map.resize();
    }
    if (focusMap && open) map.getCanvas().focus({ preventScroll: true });
  }
  function setDockPinned(pinned) {
    dockPinned = pinned;
    try { localStorage.setItem(DOCK_KEY, pinned ? 'epingle' : ''); } catch { /* stockage indisponible */ }
    setDockOpen(pinned || dockOpen);
  }
  dock.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') clearTimeout(dockCloseId);
  });
  dock.addEventListener('pointermove', (event) => {
    // Au changement de manche, la carte peut apparaître sous un curseur immobile.
    if (sideBySideMap.matches || hintSelection || dockOpen || event.pointerType !== 'mouse' || event.buttons || document.body.dataset.state !== 'guess') return;
    setDockOpen(true);
  });
  dock.addEventListener('pointerleave', (event) => {
    if (sideBySideMap.matches || event.pointerType !== 'mouse' || dockPinned || event.buttons) return;
    clearTimeout(dockCloseId);
    dockCloseId = setTimeout(() => setDockOpen(false), 100);
  });
  $('map-opener').addEventListener('click', (event) => setDockOpen(true, { focusMap: event.detail === 0 }));
  $('dock-expand').addEventListener('click', () => {
    if (dockOpen && dockPinned) setDockPinned(false);
    setDockOpen(!dockOpen);
  });
  $('dock-toggle').addEventListener('click', () => {
    if (dockOpen && dockPinned) setDockPinned(false);
    setDockOpen(!dockOpen);
  });
  $('dock-pin').addEventListener('click', () => setDockPinned(!dockPinned));
  // Au doigt, toucher la photo referme le plan.
  $('photo-viewport').addEventListener('pointerdown', (event) => {
    if (!sideBySideMap.matches && event.pointerType !== 'mouse' && dockOpen && !dockPinned) setDockOpen(false);
  });
  new ResizeObserver(layoutPhotoOverlays).observe($('photo-wrap'));

  // ---------- Branchements ----------
  map.on('click', (e) => placeGuess(e.lngLat));
  progressButtons.forEach((button, index) => button.addEventListener('click', () => browseRound(index)));
  $('action-btn').addEventListener('click', () => validate(false));
  $('next-btn').addEventListener('click', next);
  $('hint-btn').addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse' && canSelectHint() && !hintSelection) showHintFrame(defaultHintRegion());
  });
  $('hint-btn').addEventListener('pointerleave', () => {
    if (!hintSelection && !$('hint-btn').disabled) showHintFrame(null);
  });
  $('hint-btn').addEventListener('click', useHint);
  $('hint-full-btn').addEventListener('click', () => {
    sound.play('hint');
    unlockHint(HINT_FULL_COST);
  });
  $('zoom-in').addEventListener('click', () => smoothly(() => zoomCenter(1.6)));
  $('zoom-out').addEventListener('click', () => smoothly(() => zoomCenter(1 / 1.6)));
  $('zoom-reset').addEventListener('click', () => smoothly(resetZoom));
  const lobbySplit = bindCompare($('lobby-compare'), $('lob-range'));
  const resultSplit = bindCompare($('compare'), $('range'));
  const viewerSplit = bindCompare($('viewer-compare'), $('viewer-range'));
  function returnToLobby() {
    if (onTodayPage) return location.assign(playUrl);
    history.replaceState(null, '', location.pathname);
    verifiedInvite = null;
    openLobby();
    $('game-main').focus({ preventScroll: true });
  }
  $('home-btn').addEventListener('click', returnToLobby);

  $('photo-retry').addEventListener('click', () => { if (!game.verified?.pending) startRound(roundProgress()); });
  $('photo-skip').addEventListener('click', () => recordRound('photo'));
  $('resume-btn').addEventListener('click', resumeFree);
  // Ouvrir les crédits réduit le plan : on recadre sur les repères.
  $('res-links').addEventListener('toggle', () => setTimeout(() => game.revealFit?.(300), 30));
  $('lob-full').addEventListener('click', () => openViewer(lobbyPhoto, $('lob-range').value));
  $('res-full').addEventListener('click', () => openViewer(game.photos[revealedRoundIndex()], $('range').value));

  document.querySelectorAll('[role="radiogroup"]').forEach((group) => group.addEventListener('keydown', (event) => {
    const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!direction) return;
    const buttons = [...group.querySelectorAll('button:not(:disabled)')];
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = buttons[(index + direction + buttons.length) % buttons.length];
    next.click();
    next.focus();
  }));
  document.querySelectorAll('[data-setting]').forEach((b) => b.addEventListener('click', () => {
    const key = b.dataset.setting;
    store.settings[key] = key === 'timer' ? +b.dataset.value : b.dataset.value;
    save({ settings: store.settings });
    renderSettings();
  }));
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    store.settings.modes[b.dataset.mode] = !store.settings.modes[b.dataset.mode];
    save({ settings: store.settings });
    renderSettings();
  }));
  $('arr-select').addEventListener('change', (e) => {
    store.settings.arr = +e.target.value;
    save({ settings: store.settings });
    renderSettings();
  });
  $('play-btn').addEventListener('click', () => {
    if (verifiedChallenges) return beginVerified('free', { settings: store.settings, seen: store.seen }, '?partie=1', false);
    startFree(freePhotos(allPhotos, missions, store.settings, store.seen), store.settings, false, null);
  });
  $('verified-btn').addEventListener('click', () => {
    if (!verifiedInvite) return;
    const invite = verifiedInvite.id;
    beginVerified('invite:' + invite, { invite }, new URL(verifiedChallengeUrl(invite)).search);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && document.body.dataset.state === 'lobby') openLobby();
  });
  $('share-btn').addEventListener('click', () => {
    track('Score partagé', kindLabel());
    shareScore();
  });
  $('recap-view').addEventListener('click', () => openViewer(game.photos[selectedRecap], 50));
  $('defi-btn').addEventListener('click', () => {
    track('Ami défié', kindLabel());
    const url = game.verified ? verifiedChallengeUrl(game.verified.shareId) : challengeUrl(game.photos, game.settings, total());
    shareOrCopy(GAME_NAME + ' : ' + fmtInt.format(total()) + ' pts. À vous de battre ce score sur les mêmes photos de 1970.', url, 'Lien du défi copié.');
  });
  $('again-btn').addEventListener('click', returnToLobby);

  document.addEventListener('click', (event) => {
    const control = event.target.closest('button:not(:disabled), .daily, summary');
    if (control && !control.matches('#sound-toggle, #hint-full-btn, #action-btn, #next-btn, .maplibregl-ctrl-attrib-button')) sound.play('click');
  });

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || $('viewer').open || photoDialog.open) return;
    const state = document.body.dataset.state;
    if (reviewIndex !== null && e.key === 'Escape') {
      e.preventDefault();
      returnToCurrentRound();
      return;
    }
    if (state === 'guess' && e.key === 'Escape' && hintSelection) {
      e.preventDefault();
      setHintSelection(null);
      $('hint-btn').focus({ preventScroll: true });
      return;
    }
    if (state === 'guess' && e.key === 'Escape' && dockOpen) {
      e.preventDefault();
      if (dockPinned) setDockPinned(false);
      setDockOpen(false);
      $(sideBySideMap.matches ? 'dock-expand' : 'map-opener').focus({ preventScroll: true });
      return;
    }
    if (state === 'guess' && e.key === 'Escape' && zoom.s > 1) {
      e.preventDefault();
      smoothly(resetZoom);
      return;
    }
    if (state === 'guess' && sideBySideMap.matches && !e.altKey && !e.ctrlKey && !e.metaKey && $('letter-shortcuts').checked
        && !e.target.closest('input, select, textarea, [contenteditable]')) {
      const key = e.key.toLowerCase();
      if (key === 'p' && !hintSelection) {
        e.preventDefault();
        map.getCanvas().focus({ preventScroll: true });
        return;
      }
      if (key === 'i' && !$('hint-btn').hidden && !$('hint-btn').disabled) {
        e.preventDefault();
        $('hint-btn').click();
        if (!hintSelection) $('hint-btn').focus({ preventScroll: true });
        return;
      }
    }
    if (state === 'guess' && reviewIndex === null && e.target === map.getCanvas()) {
      if (e.key === ' ') {
        e.preventDefault();
        placeGuess(map.getCenter());
      } else if (e.key === 'Enter' && game.guess) {
        e.preventDefault();
        validate(false);
      }
      return;
    }
    if (e.target.closest('input, select, textarea, button, a, summary, .maplibregl-canvas')) return;
    if (state === 'guess' && reviewIndex === null && (e.key === 'Enter' || e.key === ' ') && game.guess) {
      e.preventDefault();
      validate(false);
      return;
    }
    if ((state === 'reveal' || reviewIndex !== null) && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      next();
    }
  });

  // ---------- Chargement ----------
  function setStateOnLoadError(message) {
    document.body.dataset.state = 'loading';
    $('load-message').textContent = message;
    $('load-retry').hidden = false;
    $('load-retry').onclick = () => location.reload();
  }
  async function loadClassicCatalog() {
    dailyPhotos = (await import('./daily.mjs')).dailyPhotos;
    const response = await fetch('photos.json', { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('Catalogue indisponible');
    const data = await response.json();
    if (!Array.isArray(data?.photos) || data.photos.length < ROUNDS) throw new Error('Catalogue incomplet');
    return data;
  }
  const params = new URLSearchParams(location.search);
  (verifiedChallenges ? loadLobby() : loadClassicCatalog())
    .catch(() => {
      setStateOnLoadError('Impossible de charger le catalogue des photos.');
      return null;
    })
    .then((data) => {
      if (!data) return;
      if (verifiedChallenges) {
        demoPair = data.pair;
        arrCounts = new Map(Object.entries(data.arrCounts).map(([number, count]) => [+number, count]));
      } else {
        imagePrefix = data.imagePrefix || imagePrefix;
        allPhotos = data.photos.map((p) => Object.assign(p, { arr: arrondissementNumber(p.place) }));
        missions = data.missions ?? [];
        photosById = new Map([...allPhotos, ...missions].map((p) => [p.id, p]));
        for (const p of allPhotos) if (p.arr) arrCounts.set(p.arr, (arrCounts.get(p.arr) || 0) + 1);
      }
      contestSquares = data.grid ?? [];
      gridFeatures = contestSquares.map((bounds) => squareFeature(bounds, 'grid'));
      $('home-btn').disabled = false;
      const sel = $('arr-select');
      for (let n = 1; n <= 20; n++) {
        if ((arrCounts.get(n) || 0) < ROUNDS * 2) continue;
        const o = document.createElement('option');
        o.value = String(n);
        const count = arrCounts.get(n);
        o.textContent = arrLabel(n) + ' · ' + count + (count === 1 ? ' photo' : ' photos');
        sel.appendChild(o);
      }
      if (!sel.options.length) {
        document.querySelector('[data-value="quartier"]').disabled = true;
        store.settings.area = 'paris';
      } else if (![...sel.options].some((option) => +option.value === store.settings.arr)) {
        store.settings.arr = +sel.options[0].value;
      }

      if (onTodayPage) return startDaily(parisDate());
      if (params.has(INVITE_PARAM)) return openVerified(params.get(INVITE_PARAM));
      if (verifiedChallenges && params.has('partie')) return resumeFree();
      if (params.has('defi')) {
        const challenge = parseChallenge(params);
        if (challenge) {
          if (verifiedChallenges) return beginVerified('legacy:' + location.search, {
            settings: challenge.settings, legacy: { ids: challenge.ids, score: challenge.opponent },
          }, location.search);
          const saved = (load() ?? store).challenge;
          startFree(challenge.photos, challenge.settings, true, challenge.opponent, saved?.key === location.search ? saved : null);
        } else {
          openLobby();
          setNotice('Ce défi est incomplet ou certaines photos ne sont plus disponibles.');
        }
        return;
      }
      const day = params.get('jour');
      if (params.get('mode') === 'daily') return location.replace(todayUrl);
      if (isDailyDate(day ?? '')) return startDaily(day);
      openLobby();
      if (day) setNotice('Cette partie du jour n’est pas disponible.');
    })
    .catch(() => setStateOnLoadError('Impossible de démarrer Parisdle.'));

})();
