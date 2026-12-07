# Publication sur Cloudflare Pages

Paris GO est servi sur `https://parisgo.eliebrosset.com/`. Parisdle est servi sur
`https://parisdle.eliebrosset.com/` et la partie du jour sur `/today/`. GitHub Pages reste accessible
pour les liens existants. L’API du jeu utilise le Worker `parisdle-api` et sa base D1 existante.

Déployer d’abord le Worker en suivant le [guide de développement](../../docs/DEVELOPPEMENT.md#brancher-github-pages).
Le Worker doit autoriser à la fois le domaine Parisdle et l’origine historique de GitHub Pages.

Depuis la racine du dépôt, après avoir installé les dépendances web, préparer les deux sites publics.

```bash
npm run build:web
PARISDLE_API_ORIGIN=https://parisdle-api.eliebrosset.workers.dev \
  node apps/web/scripts/prepare-cloudflare-pages.mjs
```

Publier `apps/web/dist/cloudflare/parisgo` dans le projet Pages `parisgo` et
`apps/web/dist/cloudflare/parisdle` dans le projet `parisdle`. Déclarer chaque sous-domaine dans son
projet Pages avant d’ajouter chez o2switch son CNAME vers l’adresse `pages.dev` attribuée.

Le workflow Pages peut republier les deux sites après chaque mise à jour des données ou du code web.
Configurer les variables GitHub `CLOUDFLARE_ACCOUNT_ID` et `PARISDLE_API_ORIGIN`, puis le secret
`CLOUDFLARE_PAGES_API_TOKEN` avec le droit d’écriture Cloudflare Pages sur le compte concerné.
Activer cet envoi avec la variable `CLOUDFLARE_PAGES_ENABLED=true`.

Le Worker embarque le catalogue des réponses : il le garde en mémoire et ne lit rien de plus à
chaque partie. Avec `CLOUDFLARE_WORKER_ENABLED=true`, le même workflow le redéploie avant les sites
lorsque l’empreinte de son catalogue, de son code, de sa configuration ou de ses migrations diffère
de celle du déploiement en ligne. Le secret `CLOUDFLARE_WORKER_API_TOKEN` porte les droits
d’écriture Workers Scripts et D1 du compte. Un relevé sans nouvelle photo ne redéploie rien.

Après validation de la notice de confidentialité, activer Web Analytics dans l’onglet Metrics des
deux projets puis les republier. Vérifier la partie du jour sur le domaine public, les liens entre
les deux sites et le statut `404` des fichiers `photos.json`, `daily.mjs` et `daily-pool.mjs` à la
racine du jeu.
