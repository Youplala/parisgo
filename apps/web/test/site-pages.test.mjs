import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(root, 'public');
const pagesUrl = new URL('https://youplala.github.io/parisgo/');
const pages = [
  ['/', 'index.html'],
  ['/support/', 'support/index.html'],
  ['/confidentialite/', 'confidentialite/index.html'],
  ['/conditions/', 'conditions/index.html'],
  ['/sources/', 'sources/index.html'],
  ['/play/', 'play/index.html'],
  ['/daily/', 'daily/index.html'],
];

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('publie toutes les pages requises par la fiche App Store', () => {
  for (const [route, relativePath] of pages) {
    const html = read(`public/${relativePath}`);
    assert.match(html, /<html lang="fr">/);
    assert.match(html, /<meta name="viewport"/);
    assert.match(html, /<title>[^<]+<\/title>/);
    const publicUrl = new URL(route.slice(1), pagesUrl).href;
    assert.ok(html.includes(`<meta property="og:url" content="${publicUrl}">`), publicUrl);
    const canonical = route === '/daily/' ? new URL('play/', pagesUrl).href : publicUrl;
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), canonical);
  }
});

test('résout chaque lien interne vers un fichier du site', () => {
  for (const relativePath of [...pages.map(([, file]) => file), '404.html']) {
    const html = read(`public/${relativePath}`);
    const links = [...html.matchAll(/(?:href|src)="([^"#?]+)"/g)]
      .map((match) => match[1])
      .filter((link) => link.startsWith(pagesUrl.href) || !/^(?:https?:|mailto:|tel:)/.test(link))
      .map((link) => link.replace(pagesUrl.origin, ''));
    const pageDirectory = path.dirname(path.join(site, relativePath));
    for (const link of links) {
      const candidate = link.startsWith(pagesUrl.pathname)
        ? path.join(site, decodeURIComponent(link.slice(pagesUrl.pathname.length)))
        : path.resolve(pageDirectory, decodeURIComponent(link));
      const resolved = link.endsWith('/') ? path.join(candidate, 'index.html') : candidate;
      assert.ok(fs.existsSync(resolved), `${relativePath}: ${link} ne résout pas vers ${resolved}`);
    }
  }
});

test('la confidentialité décrit le traitement local et le dépôt tiers manuel', () => {
  const privacy = read('public/confidentialite/index.html');
  assert.match(privacy, /sans compte/);
  assert.match(privacy, /photothèque en ajout uniquement/);
  assert.match(privacy, /sélecteur privé du système transmet uniquement la photo sélectionnée/);
  assert.match(privacy, /La date et le GPS sont conservés séparément/);
  assert.match(privacy, /si votre version de Paris GO propose l’import/);
  assert.match(privacy, /JPEG, PNG et HEIC/);
  assert.match(privacy, /sélecteur masque la localisation/);
  assert.match(privacy, /EXIF, XMP, IPTC et des commentaires/);
  assert.match(privacy, /profils de couleur ICC/);
  assert.match(privacy, /Nominatim.*geo\.api\.gouv\.fr/);
  assert.match(privacy, /avant la validation.*géocodage dès l’ouverture/);
  assert.match(privacy, /sans notification push/);
  assert.match(privacy, /Le commentaire reste libre/);
  assert.match(privacy, /Photo refaite avec Paris GO/);
  assert.match(privacy, /ajoutée lors de l’envoi/);
  assert.match(privacy, /confirmation de réception est distincte de la publication/);
  assert.match(privacy, /maps\/documentation\/android-sdk\/play-data-disclosure/);
  assert.match(privacy, /Aucun dépôt n’est automatique/);
  assert.match(privacy, /transmises directement à l’Observatoire/);
  assert.match(privacy, /OpenStreetMap/);
  assert.match(privacy, /Automattic/);
  assert.match(privacy, /mailto:eliebrosset@gmail\.com/);
});

test('la confidentialité décrit le stockage des parties Parisdle', () => {
  const privacy = read('public/confidentialite/index.html');
  assert.match(privacy, /enregistre chez Cloudflare un identifiant aléatoire de partie/);
  assert.match(privacy, /un jeton de reprise/);
  assert.match(privacy, /expirent 30 jours après leur création/);
  assert.match(privacy, /base active, hébergée dans l’Union européenne/);
});

test('propose un canal d’assistance privé', () => {
  const support = read('public/support/index.html');
  assert.match(support, /mailto:eliebrosset@gmail\.com/);
  assert.match(support, /Assistance privée/);
});

test('les crédits du jeu pointent directement vers la fiche de la photo', () => {
  const game = read('public/play/game.js');
  assert.match(game, /const FICHE_URL = 'https:\/\/observatoire-photo\.paris\/map#\/fiche\/element\/'/);
  assert.match(game, /FICHE_URL \+ encodeURIComponent\(photo\.id\)/);
});

test('plan du site, robots et partage utilisent les URL publiques', () => {
  const sitemap = read('public/sitemap.xml');
  for (const [route] of pages) {
    assert.ok(sitemap.includes(`<loc>${new URL(route.slice(1), pagesUrl)}</loc>`), route);
  }
  assert.ok(read('public/robots.txt').includes(`Sitemap: ${new URL('sitemap.xml', pagesUrl)}`));
  assert.ok(read('public/play/game.js').includes(pagesUrl.href));
  for (const file of [...pages.map(([, name]) => name), '404.html', 'robots.txt', 'sitemap.xml', 'play/game.js']) {
    assert.doesNotMatch(read('public/' + file), /youplala\.github\.io\/reprise\/|(?:src|href)="\/reprise\//i);
  }
});

test('les métadonnées Apple partagent une base commune pour le site', () => {
  const info = JSON.parse(read('../mobile/store.config.json')).apple.info['fr-FR'];
  const marketing = new URL(info.marketingUrl);
  assert.equal(marketing.origin, pagesUrl.origin);
  assert.equal(info.supportUrl, new URL('support/', marketing).href);
  assert.equal(info.privacyPolicyUrl, new URL('confidentialite/', marketing).href);
});

test('le workflow publie uniquement les fichiers préparés pour le site', () => {
  const workflow = read('../../.github/workflows/pages.yml');
  assert.match(workflow, /pages: write/);
  assert.match(workflow, /id-token: write/);
  assert.match(workflow, /path: apps\/web\/dist\/pages/);
  assert.match(workflow, /node apps\/web\/scripts\/prepare-pages\.mjs/);
  assert.match(workflow, /npm run build --workspace @parisgo\/web/);
  assert.match(workflow, /actions\/deploy-pages@v\d+/);
});

test('l’accueil du site et Parisdle racontent la même chose, avec les mêmes mots', () => {
  const landing = read('public/index.html');
  const game = read('public/play/index.html');
  const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;| | /g, ' ').replace(/\s+/g, ' ').trim();
  const footerNotice = (html) => text(/<footer class="footer">[\s\S]*?<p>([\s\S]*?)<\/p>/.exec(html)[1]);
  assert.equal(footerNotice(game), footerNotice(landing), 'la mention légale du pied de page doit être identique');
  assert.match(footerNotice(landing), /en partenariat avec la Bibliothèque historique de la Ville de Paris/);

  const landingCards = [...landing.matchAll(/<li>\s*<span class="together-k">[\s\S]*?<p>([\s\S]*?)<\/p>/g)].map((m) => text(m[1]));
  const gameCards = [...game.matchAll(/<li>\s*<span class="collective-k">[\s\S]*?<small>([\s\S]*?)<\/small>/g)].map((m) => text(m[1]));
  assert.equal(landingCards.length, 3);
  assert.deepEqual(gameCards, landingCards, 'les trois cartes « Une aventure collective » doivent être identiques');
  for (const html of [landing, game]) assert.match(html, /Une aventure collective, gratuite et amateur/);

  // Les petits titres restent en texte simple dans les deux feuilles de style.
  for (const css of ['public/assets/site.css', 'public/play/game.css']) {
    assert.doesNotMatch(read(css).match(/^\.kicker \{[^}]*\}/m)[0], /uppercase/, css + ' : .kicker sans capitales');
  }
});
