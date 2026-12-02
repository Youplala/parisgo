# Contribuer à Paris GO

Merci de votre intérêt ! Paris GO est un projet bénévole et indépendant : chaque retour,
correction ou idée compte. Ce guide explique comment préparer une contribution qui pourra être
relue et fusionnée rapidement.

## Avant de commencer

- **Une question, un bug, une idée ?** Ouvrez une [issue](https://github.com/Youplala/parisgo/issues/new/choose)
  avec le modèle adapté. Pour une faille de sécurité, suivez plutôt [SECURITY.md](SECURITY.md).
- **Un changement important ?** Discutez-en d'abord dans une issue : cela évite de travailler
  sur une piste qui ne sera pas retenue.
- En participant, vous acceptez le [code de conduite](CODE_OF_CONDUCT.md).

## Installer l'environnement

Prérequis : Node.js 22 (voir `.nvmrc`), npm, et pour les builds natifs un Mac avec Xcode 27
(iOS) ou Android Studio avec un JDK 17 (Android).

```bash
git clone https://github.com/Youplala/parisgo.git
cd parisgo
npm ci                       # installe aussi les hooks Git de .githooks/
cp apps/mobile/.env.example apps/mobile/.env.local   # Android : renseigner GOOGLE_MAPS_API_KEY
npm run ios                  # ou : npm run android
```

L'app a besoin d'un *development build* : `react-native-maps`, `expo-camera`,
`expo-media-library` et `expo-glass-effect` ne fonctionnent pas dans Expo Go. Les détails
(simulateur, émulateur, formulaire de test) sont dans [docs/DEVELOPPEMENT.md](docs/DEVELOPPEMENT.md).

## Vérifier son travail

```bash
npm run check:web    # site et Parisdle
npm run check        # TypeScript + lint + tests (Node puis Jest)
npm run export:ios   # bundle JavaScript iOS
```

Une pull request limitée au web lance `check:web`. Les changements mobiles ou partagés
passent par `check` et `export:ios`. Caméra, permissions, carte et formulaire officiel se
vérifient sur un build natif. Indiquez dans la PR ce que vous avez réellement testé.

Ajoutez un test à chaque correction de bug et à chaque comportement nouveau :

- `apps/mobile/test/` : `*.test.mjs` pour les tests Node (`node:test`, utilitaires purs et contrats
  de sources), `*.test.{js,ts,tsx}` pour les tests Jest des composants et services ;
- `apps/web/test/` : site et Parisdle ; `packages/data/test/` : ingestion et garde-fou vie privée.

## Commits et branches

Le dépôt suit [Conventional Commits](https://www.conventionalcommits.org/fr/v1.0.0/), en
anglais. Les hooks
`commit-msg` et `pre-push` le vérifient en local, et la CI contrôle le titre de la PR, le nom de
la branche et chaque commit.

```text
type(scope): short imperative summary in English, no final period

Optional body, in English: why the change, not how.
```

| Type | Usage |
| --- | --- |
| `feat` | nouvelle fonctionnalité visible |
| `fix` | correction de bug |
| `docs` | documentation seule |
| `refactor` | restructuration sans changement de comportement |
| `perf` | amélioration de performance |
| `test` | tests seuls |
| `build` | dépendances, configuration Expo/EAS, outillage de build |
| `ci` | workflows GitHub Actions |
| `chore` | maintenance, données, divers |
| `style` | mise en forme sans effet sur le code |
| `revert` | annulation d'un commit |

Scopes courants : `map`, `camera`, `submission`, `fieldbook`, `photos`, `walks`, `share`,
`onboarding`, `data`, `site`, `parisdle`, `ios`, `android`, `deps`. Un `!` après le scope
(`feat(data)!:`) signale un changement incompatible.

Les branches partent de `main` et se nomment `type/sujet-en-kebab-case` en anglais, par
exemple `feat/photo-gps-import` ou `fix/submission-receipt`.

L'historique public ne mentionne aucun assistant de code : ni dans les commits, ni dans les
branches, ni dans les PR (pas de ligne `Co-Authored-By` automatique).

## Pull requests

1. Une PR = un sujet. Gardez le diff ciblé et sans fichiers générés.
2. Titre au format Conventional Commits : il devient le message du commit fusionné.
3. Remplissez le modèle : changement, issue liée (`Closes #…`), validation réalisée,
   recette native restante.
4. La CI doit être verte. La fusion se fait en *squash* après relecture.

## Règles propres au projet

- **Vie privée** : l'ingestion filtre les champs par liste blanche et refuse toute adresse
  e-mail. Ne publiez ni ne journalisez jamais de donnée de contact issue de l'Observatoire.
- **Dépôt officiel** : l'app prépare le formulaire de l'Observatoire, mais c'est toujours la
  personne qui saisit son identité, donne son accord et appuie sur Envoyer. N'automatisez
  jamais un vrai dépôt ; utilisez la fixture locale pour tester.
- **Droits** : la licence MIT couvre le code, pas les photographies ni les données de
  l'Observatoire. Conservez les attributions existantes.
- **Secrets** : rien dans le dépôt, rien dans une variable `EXPO_PUBLIC_*`.
- **Langue** : l'interface et la documentation sont en français ; les messages de commit, les
  titres de PR et les noms de branches sont en anglais.
