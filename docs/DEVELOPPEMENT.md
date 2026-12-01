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

Un *development build* est nécessaire : l'app utilise `react-native-maps`, `expo-camera`,
`expo-media-library` et `expo-glass-effect`, absents d'Expo Go. Pour un iPhone branché :
`npx expo run:ios --device`.

## Vérifications

| Commande | Rôle |
| --- | --- |
| `npm run check` | TypeScript, lint, tests Node puis Jest |
| `npm run export:ios` | bundle JavaScript iOS, comme la CI |
| `npm run data:test` | contrat de source et garde-fou vie privée |
| `npm run build:web` | données du site et de Parisdle, depuis le relevé |
| `npm test -w @parisgo/mobile` | tests d’un seul espace (`@parisgo/web`, `@parisgo/data`) |
| `npm run lint:commit -- --range origin/main..HEAD` | conventions des commits |

Les tests Jest couvrent en priorité la persistance du carnet, le bridge du formulaire officiel,
la validation du snapshot et les utilitaires purs. Plusieurs tests Node vérifient des contrats
de source (textes de confidentialité, URL publiques, garde-fous) en lisant les fichiers.

Le lint racine (`expo lint .`) couvre les sources mobiles, les tests, les scripts et la
configuration ; les sorties générées et la carte MapLibre embarquée sont exclues. L'export vérifie le
bundle JavaScript iOS : il ne remplace ni une validation sur iPhone ni un build EAS.

## Parisdle protégé en local

Avec Node.js 22.12 ou plus récent, lancer depuis la racine :

```bash
npm ci
npm run dev -w @parisgo/web
```

Wrangler applique les migrations à la base D1 locale, puis sert le site et le Worker à la
même adresse. Ouvrir [Parisdle en local](http://127.0.0.1:8787/play/) et choisir « Jouer une partie ».
La partie protégée se joue sur cinq vues. À la fin, on peut copier un lien de défi et l’ouvrir
dans une deuxième fenêtre pour jouer les mêmes vues et comparer les scores. Le lien dépend de ce
serveur local. Recharger l’onglet reprend la partie à la première manche non validée.

D1 conserve les repères et les scores dans `apps/web/.wrangler/state`, ignoré par Git. Le lien public
du défi contient un identifiant de partage. Le jeton de partie reste dans le stockage de session de
l’onglet. Le catalogue et le tirage du mode classique sont exclus des fichiers servis par Wrangler.
Le Worker relaie les octets de la seule photo en cours, sans métadonnées ni nom d’origine. Il envoie
le lieu et les crédits détaillés après validation. Les données de référence restent publiques en
dehors de ce serveur. GitHub Pages sert le mode classique, y compris les anciens liens de défi.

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
