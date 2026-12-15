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

La mesure d’audience passe par Umami, auto-hébergé sur `stats.eliebrosset.com` : le script est ajouté
aux pages des deux sites par `prepare-cloudflare-pages.mjs`, avec `assets/clicks.mjs` qui compte les liens
sortants et les parties (commencées, terminées, partagées). Toute nouvelle action comptée doit être décrite
dans la notice de confidentialité. Web Analytics de Cloudflare reste
désactivé. Vérifier la partie du jour sur le domaine public, les liens entre
les deux sites et le statut `404` des fichiers `photos.json`, `daily.mjs` et `daily-pool.mjs` à la
racine du jeu.

## Statistiques des défis quotidiens

Après chaque réponse et à la reprise, le Worker agrège les parties terminées encore valides
du même jour et du même tirage, avec un repère sur chaque photo. Cela inclut les parties
jouées depuis les archives. La migration `0005_daily_comparison.sql` ajoute uniquement un index.
Le mode statique, les parties libres et les défis entre amis utilisent des anecdotes personnelles.

Il faut quatre autres parties pour comparer les scores. La réponse ne contient ni rang ni
effectif. Les pourcentages, moyennes et histogrammes ne concernent que les photos déjà jouées.
Les graphiques excluent la partie en cours. Les totaux ne sont comparés qu’après les cinq
repères. Le top inclut le score du joueur et ses ex æquo, arrondi vers le haut par tranches
de cinq points de pourcentage sous vingt autres parties et au dixième de point au-delà.
Les scores ne sont pas recopiés dans un historique supplémentaire.

## Référencement de Parisdle

Le [sitemap de Parisdle](https://parisdle.eliebrosset.com/sitemap.xml) contient l’accueil, les
archives des défis, les règles et l’entrée des salons privés. `/today/` lance directement le défi et partage la canonique de
l’accueil, car les deux routes utilisent le même écran. Les liens d’édition, de partie et de défi
restent accessibles avec leurs paramètres. Les pages du jeu servies par GitHub Pages indiquent
les mêmes canoniques que Cloudflare Pages.

Pour suivre la publication, ouvrir la propriété `https://parisdle.eliebrosset.com/` dans
[Google Search Console](https://search.google.com/search-console), soumettre `sitemap.xml` et
inspecter l’accueil et les règles. Vérifier la canonique choisie par Google après exploration.
Dans Performance, suivre les clics, les impressions, le CTR et la position moyenne en France
pour la requête exacte « Parisdle », puis les recherches génériques par page, sur des périodes
comparables de 28 jours. Consulter séparément les rapports Discover et IA générative dès qu’ils
sont disponibles et vérifier que la propriété est incluse dans les fonctionnalités d’IA de la
Recherche. [Aide à l’inspection](https://support.google.com/webmasters/answer/9012289) ·
[Rapport IA générative](https://support.google.com/webmasters/answer/16984139?hl=fr).

L’alias technique `parisdle.pages.dev` déclare le domaine public comme canonique. Pour faire
converger aussi les visites directes vers ce domaine, configurer dans Cloudflare une redirection
permanente de cet alias qui conserve chemin et paramètres.
[Guide Cloudflare](https://developers.cloudflare.com/pages/how-to/redirect-to-custom-domain/).
