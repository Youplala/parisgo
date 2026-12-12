<p align="center">
  <img src="apps/web/public/assets/app-icon.png" alt="" width="96" height="96">
</p>

<h1 align="center">Paris GO</h1>

<p align="center">
  <strong>Retrouvez les photos de Paris prises en 1970 et refaites-les aujourd'hui.</strong>
</p>

<p align="center">
  <a href="https://github.com/Youplala/parisgo/actions/workflows/quality.yml"><img src="https://github.com/Youplala/parisgo/actions/workflows/quality.yml/badge.svg" alt="Qualité"></a>
  <a href="https://github.com/Youplala/parisgo/releases"><img src="https://img.shields.io/github/v/release/Youplala/parisgo?label=version" alt="Dernière version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue.svg" alt="Licence MIT"></a>
  <a href="https://docs.expo.dev/"><img src="https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&amp;logoColor=white" alt="Expo SDK 58"></a>
  <a href="https://www.conventionalcommits.org/fr/v1.0.0/"><img src="https://img.shields.io/badge/Conventional%20Commits-1.0.0-fe5196?logo=conventionalcommits&amp;logoColor=white" alt="Conventional Commits"></a>
</p>

<p align="center">
  <a href="https://youplala.github.io/parisgo/">Site</a> ·
  <a href="https://parisdle.eliebrosset.com/">Parisdle</a> ·
  <a href="CONTRIBUTING.md">Contribuer</a> ·
  <a href="https://github.com/Youplala/parisgo/issues/new/choose">Signaler un problème</a>
</p>

---

En 1970, la FNAC et la Ville de Paris organisent un concours amateur d'une ampleur inédite :
Paris est découpé en carrés de 250 m, et 2 800 photographes en rapportent des dizaines de
milliers d'images, aujourd'hui conservées par la Bibliothèque historique de la Ville de Paris.

**Paris GO** vous guide jusqu'à ces points de vue, vous aide à caler le cadrage avec la caméra du
téléphone, puis compare les deux époques. L'application accompagne la campagne de
l'[Observatoire photo participatif des paysages parisiens](https://observatoire-photo.paris/),
animée par le CAUE de Paris : vos photos peuvent y être déposées, en toute transparence.

| | | | | | |
|:-:|:-:|:-:|:-:|:-:|:-:|
| <img src="apps/web/public/assets/screenshots/app/autour.jpg" width="140" alt="Accueil : la mission du jour dans le 4e arrondissement"> | <img src="apps/web/public/assets/screenshots/app/carte.jpg" width="140" alt="Carte : la grille des carrés de 1970 sur tout Paris"> | <img src="apps/web/public/assets/screenshots/app/camera.jpg" width="140" alt="Viseur : la photo de 1970 en transparence sur la caméra"> | <img src="apps/web/public/assets/screenshots/app/point-de-vue.jpg" width="140" alt="Avant/après : entrée du parc Georges-Brassens, 1970 et 2026"> | <img src="apps/web/public/assets/screenshots/app/mes-photos.jpg" width="140" alt="Mes photos : balades, photos à contribuer et badges"> | <img src="apps/web/public/assets/screenshots/app/collectif.jpg" width="140" alt="Communauté : les plus actifs et les dernières photos refaites"> |
| Autour de vous | La carte de 1970 | Le viseur | Avant / après | Mes photos | La communauté |

## Fonctionnalités

- **Carte des 1 755 carrés de 1970** et des points de vue déjà refaits, avec une mission du jour.
- **Viseur en surimpression** : la photo d'archive en transparence sur la caméra, zoom et
  comparaison à deux doigts.
- **Carnet et balades** : les photos sont gardées sur le téléphone, regroupées par sortie, avec
  badges et progression par quartier.
- **Dépôt à l'Observatoire** : le formulaire officiel est préparé (position, adresse, photos) ;
  vous gardez la main sur l'identité, l'accord et l'envoi, puis l'app suit la publication.
- **Partage** d'une carte avant/après prête à publier.
- **Parisdle**, le jeu de géographie du Paris de 1970. Retrouvez chaque jour sur la carte
  les lieux de cinq photos d’archives.

Aucun compte, aucun serveur : les captures restent sur l'appareil, et les données publiques
sont relues chaque jour depuis ce dépôt.

## Démarrage rapide

```bash
git clone https://github.com/Youplala/parisgo.git
cd parisgo
npm ci
npm run ios          # ou : npm run android (clé Google Maps requise, voir apps/mobile/.env.example)
npm run check        # TypeScript, lint et tests
```

Node.js 22 est requis, ainsi qu'Xcode 27 ou Android Studio pour les builds natifs. Le guide
complet (simulateur, émulateur, formulaire de test, publication) est dans
[docs/DEVELOPPEMENT.md](docs/DEVELOPPEMENT.md).

## Organisation du dépôt

Un monorepo npm workspaces, un dossier par livrable :

```text
apps/
├── mobile/      l'application iOS et Android (Expo) : src/, assets/, test/, app.json, eas.json
└── web/         le site et le jeu Parisdle : public/ est publié tel quel sur GitHub Pages
packages/
└── data/        le relevé de l'Observatoire : ingestion, garde-fou vie privée, JSON générés
scripts/         outillage du dépôt (conventions Git)
docs/            développement, confidentialité, publication, décisions d'architecture (adr/)
```

Chaque espace a ses tests dans son dossier `test/` ; `npm run check` les lance tous depuis la
racine.

## Les données

L'app n'interroge jamais l'API de l'Observatoire à l'exécution. Une action planifiée relit chaque
nuit les contributions publiées, filtre les champs par liste blanche, refuse toute adresse e-mail,
puis publie un relevé normalisé dans ce dépôt. L'app le télécharge au lancement, avec repli sur la
copie embarquée : elle fonctionne hors connexion et n'a pas besoin d'une mise à jour sur les
stores pour suivre la campagne.

Les auteurs et les lieux des dossiers de 1970 proviennent des notices BHVP normalisées par le
projet [paris-1970](https://framagit.org/dohseven/paris-1970). Seul un index de métadonnées est
versionné ; aucune image d'archive n'est embarquée.

## Sources et licences

**Données de l'Observatoire** : © les contributrices et contributeurs de l'Observatoire photo
participatif des paysages parisiens, animé par le CAUE de Paris. Le règlement de participation ne
place ces contributions sous aucune licence publique : ses articles 10.1 et 10.2 prévoient une
autorisation gratuite et non commerciale au bénéfice du seul CAUE de Paris et de la Ville de
Paris, nommés limitativement. Paris GO n'en est pas bénéficiaire et ne revendique aucun droit de
rediffusion. Les prénoms et noms sont affichés au titre de l'attribution, conformément à
l'article 10.3 du règlement. Aucune autre donnée personnelle n'est reprise.

La seule mention ODbL de la plateforme concerne le fond de carte OpenStreetMap, pas les
photographies ni la base de l'Observatoire.

**Grille de 1970** : découpage officiel du concours, exporté en WGS84 par le CAUE de Paris.

**Photographies de 1970** : fonds « C'était Paris en 1970 », conservé par la Bibliothèque
historique de la Ville de Paris. Elles restent sous le droit d'auteur de leurs auteurs : la clause
d'abandon des droits a été retirée du règlement du concours, et aucune cession à la Ville de Paris
n'est documentée. Elles ne sont pas embarquées dans l'application, qui les charge depuis la
visionneuse de la BHVP à partir de leurs permaliens ARK et affiche le nom du photographe, la BHVP
et le nom du fonds. Les lieux visibles dans l'app sont les lieux indexés par la BHVP à partir des
légendes des dossiers ; ils ne sont pas présentés comme une identification certaine de chaque vue.

**Reproduction lors d'un dépôt** : au moment de contribuer, l'application téléverse une copie de
la photographie d'archive dans le formulaire officiel, comme l'exige le mode d'emploi de
l'Observatoire. Cette reproduction ne fait à ce jour l'objet d'aucune autorisation écrite de la
BHVP ni du CAUE.

## Contribuer

Les contributions sont bienvenues : lisez [CONTRIBUTING.md](CONTRIBUTING.md) et le
[code de conduite](CODE_OF_CONDUCT.md). Pour une faille de sécurité, suivez
[SECURITY.md](SECURITY.md). Les assistants de code trouvent leurs consignes dans
[AGENTS.md](AGENTS.md).

## Remerciements

- le [CAUE de Paris](https://www.caue75.fr/) et l'Observatoire photo participatif des paysages
  parisiens ;
- la Bibliothèque historique de la Ville de Paris, qui conserve le fonds « C'était Paris en 1970 » ;
- le projet [paris-1970](https://framagit.org/dohseven/paris-1970) ;
- [MapLibre](https://maplibre.org/) et [OpenFreeMap](https://openfreemap.org/) pour la carte de
  Parisdle.

## Licence

Le code est publié sous [licence MIT](LICENSE). Les données de l'Observatoire et les photographies
relèvent des conditions décrites dans « Sources et licences » ci-dessus.
