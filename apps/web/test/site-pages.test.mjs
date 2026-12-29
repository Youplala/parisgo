import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(root, 'public');
const pagesUrl = new URL('https://youplala.github.io/parisgo/');
const gameUrl = new URL('https://parisdle.eliebrosset.com/');
const pages = [
  ['/', 'index.html'],
  ['/support/', 'support/index.html'],
  ['/confidentialite/', 'confidentialite/index.html'],
  ['/conditions/', 'conditions/index.html'],
  ['/sources/', 'sources/index.html'],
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
    assert.ok(html.includes(`<link rel="canonical" href="${publicUrl}">`), publicUrl);
  }
});

test('résout chaque lien interne vers un fichier du site', () => {
  for (const relativePath of [...pages.map(([, file]) => file), '404.html', 'daily/index.html',
    'play/index.html', 'play/history/index.html', 'play/regles/index.html', 'play/salon/index.html']) {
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
      // Le test du build Pages vérifie le document généré à cette adresse.
      assert.ok(resolved === path.join(site, 'play/today/index.html') || fs.existsSync(resolved), `${relativePath}: ${link} ne résout pas vers ${resolved}`);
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
  assert.match(privacy, /mailto:parisgo@eliebrosset\.com/);
});

test('la confidentialité décrit le stockage des parties Parisdle', () => {
  const privacy = read('public/confidentialite/index.html');
  assert.match(privacy, /enregistre chez Cloudflare un identifiant aléatoire de partie/);
  assert.match(privacy, /un jeton de reprise/);
  assert.match(privacy, /conservés sans limite de durée/);
  assert.match(privacy, /avant la version 1\.5 de cette page expirent toujours 30 jours après leur création/);
  assert.match(privacy, /base active, hébergée dans l’Union européenne/);
  assert.match(privacy, /Le pseudo et les messages sont enregistrés chez Cloudflare, dans l’Union européenne, le temps du salon/);
  assert.match(privacy, /10 minutes après le départ du dernier joueur, ou après 2 heures sans activité/);
  assert.match(privacy, /sans le pseudo, les messages ni le code du salon/);
});

test('propose un canal d’assistance privé', () => {
  const support = read('public/support/index.html');
  assert.match(support, /mailto:parisgo@eliebrosset\.com/);
  assert.match(support, /Assistance privée/);
});

test('les crédits du jeu pointent directement vers la fiche de la photo', () => {
  const game = read('public/play/game.js');
  assert.match(game, /const FICHE_URL = 'https:\/\/observatoire-photo\.paris\/map#\/fiche\/element\/'/);
  assert.match(game, /FICHE_URL \+ encodeURIComponent\(photo\.id\)/);
});

test('les actions de Parisdle ouvrent la démonstration du viseur de Paris GO', () => {
  const game = read('public/play/index.html');
  assert.match(game, /<a class="go" href="\.\.\/#refaire" target="_blank" rel="noopener">Refaire la photo avec Paris GO/);
  assert.match(game, /href="\.\.\/#refaire" id="cta-link"/);
  assert.match(read('public/index.html'), /id="refaire" data-screen="camera"/);
  assert.doesNotMatch(game + read('public/play/game.js'), /reprise:\/\//);
  assert.match(read('public/index.html'), /<section class="app" id="app"/);
});

test('plan du site, robots et partage utilisent les URL publiques', () => {
  const sitemap = read('public/sitemap.xml');
  for (const [route] of pages) {
    assert.ok(sitemap.includes(`<loc>${new URL(route.slice(1), pagesUrl)}</loc>`), route);
  }
  assert.doesNotMatch(sitemap, /parisdle\.eliebrosset\.com|\/play\/|\/daily\//);
  assert.ok(read('public/index.html').includes(`href="${gameUrl}">Jouer à Parisdle</a>`));
  assert.ok(read('public/daily/index.html').includes(`<link rel="canonical" href="${gameUrl}">`));
  assert.ok(read('public/robots.txt').includes(`Sitemap: ${new URL('sitemap.xml', pagesUrl)}`));
  assert.ok(read('public/play/game.js').includes(pagesUrl.href));
  for (const file of [...pages.map(([, name]) => name), '404.html', 'robots.txt', 'sitemap.xml', 'llms.txt', 'play/game.js']) {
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
  // L'artefact est publié par un autre job que celui qui le charge (relances sans doublon).
  const deployJob = /\n  deploy:\n([\s\S]*?)(?=\n  [\w-]+:\n|$)/.exec(workflow)[1];
  assert.match(deployJob, /needs: build/);
  assert.match(deployJob, /actions\/deploy-pages@v\d+/);
  assert.doesNotMatch(deployJob, /upload-pages-artifact/);
});

test('le site attribue le partenariat à l’application Paris GO et conserve les conventions de titres', () => {
  const landing = read('public/index.html');
  const game = read('public/play/index.html');
  const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;| | /g, ' ').replace(/\s+/g, ' ').trim();
  const footerNotice = (html) => text(/<footer class="footer">[\s\S]*?<p>([\s\S]*?)<\/p>/.exec(html)[1]);
  assert.match(footerNotice(landing), /Paris GO est une application.+En partenariat avec le CAUE de Paris, elle accompagne la campagne de l’Observatoire photo participatif des paysages parisiens/);
  assert.doesNotMatch(game, /\bpartenariat\b/i);

  assert.match(landing, /Une aventure collective, gratuite et amateur/);

  // Les petits titres restent en texte simple dans les deux feuilles de style.
  for (const css of ['public/assets/site.css', 'public/play/game.css']) {
    assert.doesNotMatch(read(css).match(/^\.kicker \{[^}]*\}/m)[0], /uppercase/, css + ' : .kicker sans capitales');
  }
});

test('la page d’accueil renvoie vers l’Observatoire officiel et annonce la prolongation', () => {
  const landing = read('public/index.html');
  const mission = /<section\b[^>]*\bid="mission"[^>]*>[\s\S]*?<\/section>/.exec(landing)?.[0] ?? '';
  const footer = /<footer\b[^>]*>[\s\S]*?<\/footer>/.exec(landing)?.[0] ?? '';

  assert.match(mission, /<a\b[^>]*\bhref="https:\/\/observatoire-photo\.paris\/"[^>]*>Explorer l’Observatoire sur le web/);
  assert.match(mission.replaceAll('&nbsp;', ' '), /campagne[^<]*prolongée jusqu’au 31 mai 2027/);
  assert.match(footer, /<a\b[^>]*\bhref="https:\/\/observatoire-photo\.paris\/"[^>]*>Observatoire photo participatif/);
  assert.match(footer, /Cyrille Legras/);
  assert.doesNotMatch(landing, /href="https:\/\/paris-1970-2026\.legras\.me\//);
});

test('Parisdle regroupe les trois logos et les crédits photographiques dans le pied de page', () => {
  const game = read('public/play/index.html');
  const footer = /<footer class="footer">[\s\S]*?<\/footer>/.exec(game)[0];
  const intro = game.slice(0, game.indexOf(footer));
  assert.doesNotMatch(intro, /assets\/credits\/|collective-list/);
  for (const logo of ['caue-paris', 'observatoire-photo', 'bibliotheques-paris']) {
    assert.ok(footer.includes(`../assets/credits/${logo}.png`));
    assert.ok(fs.existsSync(path.join(site, `assets/credits/${logo}.png`)));
  }
  assert.match(footer, /C’était Paris en 1970[\s\S]*?Bibliothèque historique de la Ville de Paris/);
  assert.match(footer, /Les photos d’aujourd’hui viennent de l’Observatoire/);
});
