export const OFFICIAL_ORIGIN = 'https://opppp.cartes.xyz';
export const OBSERVATOIRE_CONTRIBUTION_URL = `${OFFICIAL_ORIGIN}/elements/add`;
export const OFFICIAL_FIXTURE_ORIGIN = 'http://127.0.0.1:8791';

export type OfficialPageKind = 'form' | 'success' | 'receipt' | 'blank' | 'untrusted';

function officialUrl(value: string, fixtureEnabled: boolean): URL | undefined {
  // En recette, même la production est interdite : seules les pages locales peuvent charger.
  const origin = fixtureEnabled ? OFFICIAL_FIXTURE_ORIGIN : OFFICIAL_ORIGIN;
  try {
    const url = new URL(value);
    const rawOrigin = value.match(/^https?:\/\/[^/?#]+/i)?.[0];
    if (url.origin === origin && (fixtureEnabled ? rawOrigin : rawOrigin?.toLowerCase()) === origin) return url;
  } catch {
    // Toute URL ambiguë reste hors de la frontière de confiance.
  }
  return undefined;
}

export function officialPageKind(value: string, fixtureEnabled = false): OfficialPageKind {
  if (value === 'about:blank') return 'blank';
  const url = officialUrl(value, fixtureEnabled);
  if (!url) return 'untrusted';
  const pathname = url.pathname.replace(/\/+$/, '');
  if (pathname === '/elements/add') return 'form';
  if (pathname === '/elements/added') return 'success';
  // GoGoCarto (bouton backtomap) renvoie vers la fiche après persistance du dépôt.
  // Cette destination peut porter un reçu, mais son URL seule ne prouve aucun succès.
  if (pathname === '/map' && /^#\/fiche\/element\/[a-zA-Z0-9_-]+$/.test(url.hash)) return 'receipt';
  return 'untrusted';
}

export function isAllowedOfficialNavigation(value: string, fixtureEnabled = false) {
  const kind = officialPageKind(value, fixtureEnabled);
  return kind === 'form' || kind === 'success' || kind === 'receipt' || (fixtureEnabled && kind === 'blank');
}

export function officialContributionId(value: string, fixtureEnabled = false): string | undefined {
  if (officialPageKind(value, fixtureEnabled) !== 'receipt') return undefined;
  return new URL(value).hash.match(/^#\/fiche\/element\/([a-zA-Z0-9_-]+)$/)?.[1];
}

export function officialReceiptDocument(value: string, fixtureEnabled = false): string | undefined {
  if (fixtureEnabled && value === 'about:blank') return value;
  const url = officialUrl(value, fixtureEnabled);
  if (!url) return undefined;
  // GoGoCarto réécrit le fragment en affichant la même page. Android peut aussi
  // rapporter le chargement sans fragment. La politique de navigation reste distincte.
  const pathname = url.pathname.replace(/\/+$/, '');
  if (['/map', '/elements/add', '/elements/added'].includes(pathname)) {
    return url.origin + pathname;
  }
  return undefined;
}

export function acceptsOfficialReceiptMessage(value: string, documentUrl: string, fixtureEnabled = false) {
  if (documentUrl === 'about:blank') return fixtureEnabled && (!value || value === 'about:blank');
  if (officialReceiptDocument(documentUrl, fixtureEnabled) !== documentUrl) return false;
  // Android transmet l’origine du message ou l’URL complète selon son bridge WebView.
  return value === new URL(documentUrl).origin || officialReceiptDocument(value, fixtureEnabled) === documentUrl;
}

export function shouldInjectOfficialScripts(value: string, fixtureEnabled = false) {
  const kind = officialPageKind(value, fixtureEnabled);
  return kind === 'form' || (fixtureEnabled && kind === 'blank');
}

export function acceptsOfficialBridgeMessage(value: string, fixtureEnabled = false) {
  return shouldInjectOfficialScripts(value, fixtureEnabled);
}
