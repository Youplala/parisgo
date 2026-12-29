# Développement

Guide détaillé pour lancer, tester et publier Paris GO. Pour les conventions de contribution,
voir [CONTRIBUTING.md](../CONTRIBUTING.md).

## Prérequis

- Node.js 22 (`.nvmrc`) et npm ;
- iOS : un Mac avec Xcode 27.2 ou plus récent ;
- Android : Android Studio, un JDK 17 et une clé Google Maps.

```bash
npm ci
npm run ios       # development build sur le simulateur (depuis la racine)
npm run android   # development build sur l'émulateur
```

La première fois et après chaque changement de dépendance native, recompiler l’application
avec les commandes ci-dessus. Pour un iPhone branché, lancer `npx expo run:ios --device`
depuis `apps/mobile`. Ensuite, `npm start` lance Metro pour le client de développement de
Paris GO (`expo-dev-client`). Expo Go ne contient pas tous les modules natifs du projet.

Sous Windows, `.gitattributes` impose les fins de ligne LF. Le lien `.claude/skills` demande en plus
le mode développeur et `git clone -c core.symlinks=true` ; sans cela, Git en fait un simple fichier texte.

Seul le profil EAS `development` active le client de développement. Le profil `production`
génère un AAB Android et une application iOS pour appareil, tous deux destinés aux stores.

## Vérifications

| Commande | Rôle |
| --- | --- |
| `npm run check:web` | Lint web, tests du site et de Parisdle, cohérence des mentions de confidentialité |
| `npm run check` | TypeScript, lint, tests Node puis Jest |
| `npm run export:ios` | bundle JavaScript iOS pour les changements mobiles et partagés |
| `npm run data:test` | contrat de source et garde-fou vie privée |
| `npm run build:web` | données du site et de Parisdle, depuis le relevé |
| `npm test -w @parisgo/mobile` | tests d’un seul espace (`@parisgo/web`, `@parisgo/data`) |
| `npm run lint:commit -- --range origin/main..HEAD` | conventions des commits |

Les tests Jest couvrent en priorité la persistance du carnet, le bridge du formulaire officiel,
la validation du snapshot et les utilitaires purs. Plusieurs tests Node vérifient des contrats
de source (textes de confidentialité, URL publiques, garde-fous) en lisant les fichiers.

Pour travailler sur le site et Parisdle, installer les espaces web et données depuis la racine
avec `npm ci -w @parisgo/web -w @parisgo/data --include-workspace-root`, puis lancer `npm run check:web`.
GitHub Actions utilise le même parcours pour les PR web. Le déploiement GitHub Pages intervient
après la fusion. Le Worker Parisdle suit les commandes de déploiement ci-dessous.

La vérification complète couvre aussi les sources mobiles et l’outillage. Un essai iOS sur
simulateur ou sur iPhone utilise un build natif.

## Parisdle protégé en local

Avec Node.js 22.12 ou plus récent, lancer depuis la racine :

```bash
npm ci
npm run dev -w @parisgo/web
```

Wrangler applique les migrations à la base D1 locale, puis sert le site et le Worker à la
même adresse. Ouvrir [Parisdle en local](http://127.0.0.1:8787/play/) pour tester le comparateur,
la partie du jour, les archives, la partie libre et ses options, ou un lien de défi. Recharger
l’onglet reprend la partie à la première manche non validée. Un défi à deux se teste avec deux
profils de navigateur car chaque profil conserve sa partie.

D1 conserve les tirages, les repères, les jokers et les scores dans `apps/web/.wrangler/state`,
ignoré par Git. Le navigateur conserve un jeton de reprise et le brouillon de la manche en cours.
Le lien de défi contient un identifiant de partage distinct. La partie reprend côté serveur pour
les parties commencées avec le Worker. Les historiques du mode statique restent dans leur stockage
local. Les modes d’affichage et le chrono sont gérés par le navigateur.
Une partie et son lien sont conservés sans limite de durée. `created_at` donne sa date de création.
Les parties créées avant la migration `0006` gardent leur échéance de 30 jours : la tâche quotidienne
du Worker les efface. Les tirages quotidiens sont conservés sans données de joueurs.

Le Worker relaie la photo en cours sans ses métadonnées ni son nom d’origine. Le lieu et les
crédits détaillés arrivent après validation. Le joker partiel est recadré côté CDN. Les photos de
démonstration restent publiques et sont exclues des nouveaux tirages protégés. Les archives
antérieures à la bascule gardent leur sélection historique. La protection vise les données visibles
dans les outils du navigateur. Les archives publiques et les tentatives sur plusieurs profils restent possibles.

### Salons privés

Ouvrir [un salon en local](http://127.0.0.1:8787/play/salon/) dans plusieurs profils de navigateur :
deux onglets du même profil partagent la même place. Chaque salon est un Durable Object
(`apps/web/worker/room.mjs`) adressé par son code de cinq lettres. Il tient les connexions WebSocket,
le chrono et la discussion. Le déroulé de la partie est dans `room-game.mjs`, sans réseau ni stockage :
le temps y est un paramètre, ce qui permet de tester les délais sans attendre.

- Le serveur envoie le lieu et les repères des autres à la révélation seulement. Il calcule les scores.
- Le jeton d’un joueur passe dans l’en-tête `Sec-WebSocket-Protocol`, jamais dans une adresse. Le code
  suit le `#` du lien et n’entre pas dans les mesures d’audience.
- `ROOM_ATTEMPTS` limite les créations et les essais de codes par adresse IP. Exclure quelqu’un ferme
  l’entrée du salon jusqu’à ce que la personne qui anime la rouvre.
- Un salon se ferme 10 minutes après le départ du dernier joueur, ou après 2 heures sans activité.
  Son contenu est effacé. D1 garde une ligne par joueur et par partie (`kind` vaut `room`, `game` relie
  les joueurs d’une même partie), sans pseudo, message ni code.
- `ROOM_JURISDICTION` impose l’Union européenne en production. L’émulateur local ne connaît pas ce réglage.

L’offre gratuite de Cloudflare suffit. Si sa limite quotidienne est atteinte, les salons s’arrêtent
jusqu’à minuit UTC sans frais. Le choix est expliqué dans [l’ADR 0007](adr/0007-salons-durable-objects.md).

### Brancher GitHub Pages

1. Utiliser `apps/web/wrangler.production.jsonc` pour déployer le Worker lié à la base D1 de
   production. La date `PROTECTED_FROM` fixe le premier tirage protégé. Depuis la racine du dépôt,
   régénérer le catalogue, appliquer les migrations puis déployer :

   ```bash
   npm run build:web
   npm exec -w @parisgo/web -- wrangler d1 migrations apply DB --remote --config wrangler.production.jsonc
   npm exec -w @parisgo/web -- wrangler deploy --config wrangler.production.jsonc
   ```
   Le workflow Pages exécute ces commandes après chaque relevé ou fusion lorsque l’empreinte du
   Worker a changé (`apps/web/scripts/api-fingerprint.mjs`). Un déploiement manuel reste possible :
   le workflow suivant republie alors le Worker avec son empreinte.
2. Vérifier la réponse de `/api/challenges/lobby` et une prévalidation `OPTIONS` depuis l’origine
   GitHub Pages. Faire valider les mentions de confidentialité et la conservation des données du jeu
   avant d’ouvrir la base au public.
3. Renseigner la variable GitHub `PARISDLE_API_ORIGIN` avec l’origine HTTPS du Worker et lancer le
   workflow Pages. Le script `prepare-pages.mjs` prépare `apps/web/dist/pages` et en écarte les trois
   fichiers contenant le catalogue et le tirage historique. La variable vide sélectionne le mode
   statique. Vérifier la partie du jour depuis l’adresse publique et le statut `404` du catalogue.

## Android, formulaire officiel et suivi des dépôts

Sur Android, Google Maps requiert une clé native. La vraie valeur reste dans `apps/mobile/.env.local` en local
et dans les variables d’environnement EAS pour les builds distants :

```bash
cp apps/mobile/.env.example apps/mobile/.env.local
# renseigner GOOGLE_MAPS_API_KEY dans apps/mobile/.env.local
```

Pour tester le préremplissage, le sélecteur de photos de la WebView et son écran de confirmation
sans envoyer de contribution réelle — notamment si le serveur officiel est indisponible — lancer
Metro avec la fixture réservée au mode développement :

```bash
EXPO_PUBLIC_OFFICIAL_SUBMISSION_FIXTURE=1 npx expo start --dev-client --clear
```

La fixture affiche explicitement « TEST LOCAL », ne fait aucune requête et ne peut pas être activée
dans un build de production.

Pour tester également un vrai transfert HTTP, les doubles appuis et les réponses lentes/500,
un serveur de recette peut recevoir deux images synthétiques sur la boucle locale uniquement :

```bash
node --experimental-strip-types apps/mobile/scripts/official-submission-fixture-server.mjs
# Dans un autre terminal :
EXPO_PUBLIC_OFFICIAL_SUBMISSION_FIXTURE=1 EXPO_PUBLIC_OFFICIAL_SUBMISSION_FIXTURE_SERVER=1 npx expo start --dev-client
# Android : rediriger aussi le port local du serveur
adb reverse tcp:8791 tcp:8791
```

Ouvrir `reprise://official-submit?id=fixture-e2e&simulated=1&latitude=48.856614&longitude=2.352222&fixtureScenario=success`
dans le simulateur. Les scénarios `http500` et `slow` simulent respectivement une erreur et un reçu
après 50 secondes. Renseigner une identité fictive et accepter le règlement dans la recette.
`http://127.0.0.1:8791/__stats` expose les compteurs et les contrôles de préremplissage sans noms,
adresses e-mail ni contenu des fichiers. Ce mode bloque la navigation vers la production et ne relaie
aucun envoi. Retirer les deux variables pour revenir au vrai formulaire officiel.

Le Carnet conserve le résultat du dépôt et, si le reçu le fournit, son identifiant officiel.
À l’ouverture et au retour dans l’app, il recherche cet identifiant exact dans le relevé public
actualisé. Une photo publiée déclenche une alerte locale une seule fois avec accès à sa fiche.
La modération peut prendre plusieurs jours et le relevé peut arriver plus tard : une absence
n’est pas un refus. Les anciens dépôts sans identifiant et les réponses incertaines ne sont pas
rapprochés par nom, e-mail ou coordonnées. Le suivi reste sur le téléphone, sans compte ni notification push.

Pour rejouer le vrai formulaire sans rien envoyer, lancer Metro avec
`EXPO_PUBLIC_OFFICIAL_SUBMISSION_DRY_RUN=1` : l'envoi final est intercepté dans la page et
détaillé à l'écran. Ce mode n'existe qu'en développement.

## Publication

Les builds pour les stores passent par le workflow `release.yml` et l'approbation du
propriétaire : voir [RELEASE.md](RELEASE.md).

Le [site public](https://youplala.github.io/parisgo/) réunit la politique de confidentialité,
l’assistance, les conditions d’utilisation et les sources. Ces URLs sont utilisées par App Store
Connect et Play Console.

La clé Google Maps Android ne doit jamais être commitée. Pour un build distant, créer la variable
`GOOGLE_MAPS_API_KEY` dans l’environnement EAS `production`; le build Android de production est
volontairement bloqué si elle manque.

Les profils iOS de `apps/mobile/eas.json` fixent l’image `macos-tahoe-26.6-xcode-27.2`. Depuis avril 2027,
App Store Connect refuse les binaires compilés avec un SDK antérieur à iOS 27 (avertissement
ITMS-90725). Changer d’image impose de vérifier qu’elle embarque toujours Xcode 27 ou plus récent,
et une version stable plutôt qu’une RC. Le cycle de vie UIScene qu’exige ce SDK est fourni par
Expo depuis le SDK 58, sans réglage particulier.

Le détail des déclarations (confidentialité, captures, fiches des stores) est dans
[PUBLICATION.md](PUBLICATION.md) et le dossier de réponse à Apple dans [app-review/](app-review/).
