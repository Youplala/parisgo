/* Le plan de Paris commun au jeu et aux salons : OpenFreeMap, sans clé ni traçage, aux teintes de l'app. */
export const PARIS = [[2.2242, 48.8156], [2.4699, 48.9022]];
export const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

export function createParisMap(container) {
  const { maplibregl } = window;
  const map = new maplibregl.Map({
    container,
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
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  return map;
}

export function mapTheme() {
  const theme = getComputedStyle(document.documentElement);
  const color = (name) => theme.getPropertyValue(name).trim();
  return { ink: color('--map-ink'), accent: color('--map-accent'), paper: color('--map-paper'), muted: color('--map-muted') };
}

/** Applique les teintes et les noms français. Renvoie les couches de noms, que le jeu peut masquer. */
export function paintParisMap(map) {
  const { ink, paper } = mapTheme();
  const paints = {
    background: { 'background-color': paper },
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
  for (const [id, paint] of Object.entries(paints)) {
    if (!map.getLayer(id)) continue;
    for (const [k, v] of Object.entries(paint)) {
      try { map.setPaintProperty(id, k, v); } catch { /* propriété absente */ }
    }
  }
  const labels = [];
  for (const layer of map.getStyle().layers) {
    if (layer.type !== 'symbol') continue;
    labels.push(layer.id);
    if (!/shield/.test(layer.id)) {
      try { map.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', 'name:fr'], ['get', 'name']]); } catch { /* sans texte */ }
    }
    try {
      map.setPaintProperty(layer.id, 'text-color', layer.id.startsWith('water') ? '#4d6f80' : ink);
      map.setPaintProperty(layer.id, 'text-halo-color', paper);
    } catch { /* sans texte */ }
  }
  return labels;
}
