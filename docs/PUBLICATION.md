# Préparation des fiches App Store et Google Play

Ce document sert de source de vérité avant saisie dans App Store Connect et Play Console. Les
réponses de confidentialité doivent être revérifiées si les SDK, le formulaire de l’Observatoire
ou les flux réseau changent.

## Identité

- Nom : `Paris GO`
- Identifiant iOS : `fr.youplala.repriseparis`
- Identifiant Android : `fr.youplala.parisgo`
- Version initiale : `1.0.0`
- Langue principale : français (`fr-FR`)
- Catégorie principale suggérée : Photo et vidéo
- Catégorie secondaire suggérée : Voyages
- Politique de confidentialité :
  `https://youplala.github.io/parisgo/confidentialite/`
- Assistance : `https://youplala.github.io/parisgo/support/`
- Marketing / projet : `https://youplala.github.io/parisgo/`
- Conditions d’utilisation : `https://youplala.github.io/parisgo/conditions/`
- Sources et crédits : `https://youplala.github.io/parisgo/sources/`

Le nom du package npm, le slug Expo et le schéma utilisent `reprise`. L’APK bêta Android diffusé
avant la création de la fiche Play utilise `fr.youplala.repriseparis` et s’installe séparément.
Depuis le 1er décembre 2026, le site et le relevé téléchargé par l’app
sont servis par le dépôt `Youplala/parisgo` ; les builds antérieurs pointaient vers
`youplala.github.io/Paris-GO` et `Youplala/reprise`, qui disparaissent avec l’ancien dépôt. Un HTTP 200 des pages publiques ne prouve ni leur mise à
jour ni la configuration de ces liens dans App Store Connect.

## App Store — français

### Sous-titre (30 caractères maximum)

`Explorez Paris, capturez 1970`

### Texte promotionnel (170 caractères maximum)

`Retrouvez les points de vue du Paris de 1970, alignez votre cadrage et préparez une nouvelle photographie pour l’Observatoire.`

### Mots-clés (100 octets maximum)

`paris,photo,archives,1970,paysage,carte,histoire,patrimoine,cadrage`

### Description

Paris GO transforme Paris en terrain d’enquête photographique.

En 1970, un grand concours amateur a produit des milliers de photographies de la capitale,
aujourd’hui conservées par la Bibliothèque historique de la Ville de Paris. Paris GO vous aide à
retrouver ces lieux et à reprendre les mêmes points de vue aujourd’hui.

EXPLOREZ LA CARTE

Parcourez les secteurs du concours de 1970, repérez les photographies encore à retrouver et voyez
les reprises déjà publiées par l’Observatoire photo participatif des paysages parisiens.

RETROUVEZ LE CADRAGE

Affichez la photographie historique, rejoignez le point de vue et utilisez la superposition
pour préparer une reprise fidèle. Aucune comparaison automatique de
visages ou d’images n’est effectuée.

GARDEZ LE CONTRÔLE

Vos prises de vue sont gardées automatiquement dans « Mes photos ». Après l’animation de la revue,
une copie dans Photos est tentée avec votre autorisation d’ajout ; un refus conserve la photo dans
l’app. Vous pouvez aussi importer une photo depuis le sélecteur privé Photos ou Fichiers, sans
accès général à votre photothèque. Sa date et son éventuel GPS aident à préparer le dépôt ; ils
restent séparés de la copie JPEG, débarrassée des données EXIF, XMP, IPTC et commentaires,
avec conservation des profils de couleur. Un GPS masqué par le système n’est pas recherché ailleurs.

Paris GO ne crée aucun compte, n’affiche aucune publicité et ne dépose jamais une contribution à
votre place. Le partage volontaire peut joindre une carte avant/après, les crédits, un texte et
le lien du site à l’application que vous choisissez.

CONTRIBUEZ À L’OBSERVATOIRE

Lorsque vous ouvrez volontairement le formulaire officiel, Paris GO y prépare les informations
utiles et les deux photos. Le formulaire et son géocodeur reçoivent dès cette ouverture la position
disponible pour préparer l’adresse, comme annoncé près du bouton de contribution.
Vous gardez la main sur chaque champ, l’identité, les
consentements et l’envoi final. L’identité n’est préremplie que si vous avez choisi de la mémoriser
localement. Le commentaire reste libre ; la mention « Photo refaite avec Paris GO. » est ajoutée
au moment de votre envoi si Paris GO n’y est pas déjà mentionné, comme indiqué près du champ.

La réception d’un dépôt ne signifie pas sa publication : la modération peut prendre plusieurs
jours. Mes photos distingue les photos à contribuer, les dépôts à vérifier, ceux en attente de
publication et les photos publiées. Le suivi repose sur l’identifiant du reçu et le relevé public
actualisé ; une absence prolongée ne prouve pas un refus. Aucune relance automatique n’est envoyée.

Paris GO est une application indépendante et open source qui accompagne la campagne de
l’Observatoire photo participatif des paysages parisiens, animée par le CAUE de Paris.

### Notes pour l’équipe de review

Le [dossier App Review](app-review/README.md) réunit les consignes de recette et les éléments envoyés
pour répondre à la demande 2.1 du build 19.

L’application ne nécessite aucun compte. La dernière page de l’accueil explique l’usage de
la position ; sa seule action, « Continuer », ouvre toujours la demande système, et un refus laisse
l’application utilisable. La demande système de la caméra apparaît directement à l’ouverture du
viseur. Les nouvelles prises sont enregistrées automatiquement dans
Mes photos ; la demande Photos pour la copie en ajout uniquement arrive après l’animation de la
revue. L’import Photos utilise le sélecteur système sans lecture générale de la photothèque et
sans nouvelle copie dans Photos. Le GPS de la prise ou de l’import est conservé dans la fiche
locale, séparé du fichier image. Dès l’ouverture volontaire du formulaire, ce point est fourni
au formulaire et à son géocodeur pour préparer l’adresse avant la validation finale du dépôt.
Le client public du site utilise Nominatim et peut compléter le code postal via
`geo.api.gouv.fr/communes`. Ce constat vient de la lecture du bundle public, sans requête portant
un GPS personnel ; ce n’est pas une capture réseau d’un appareil. L’information préalable figure
près du bouton de contribution et dans le menu Mes photos. Le dépôt et le téléversement par le
formulaire restent déclenchés par la personne.

L’écran « Dépôt officiel » contient une WebView vers
`https://opppp.cartes.xyz/elements/add`. Paris GO préremplit seulement certains champs
publics vides et prépare deux fichiers, archive puis photo actuelle. L’identité est préremplie
uniquement après choix de mémorisation locale ; le commentaire reçoit à l’envoi la signature
« Photo refaite avec Paris GO. ». Paris GO ne coche aucune case et ne soumet jamais le formulaire.
Les navigations non autorisées et les fenêtres secondaires sont bloquées dans l’application.

Le code courant ouvre uniquement `https://opppp.cartes.xyz/elements/add`, désormais lié depuis
le site public de la campagne `https://observatoire-photo.paris/`. L’ancien chemin de contribution
répond HTTP 404 au contrôle du 14 décembre 2026 ; le nouveau répond HTTP 200. La navigation,
les injections, le bridge natif et la reconnaissance du reçu restent limités à la nouvelle origine
HTTPS exacte et aux chemins prévus ; l’ancien domaine n’est pas une origine de repli autorisée.
La recette sur appareils physiques reste à effectuer, sans dépôt fictif réel ; un HTTP 200 et
les tests locaux ne prouvent pas un envoi de bout en bout.

Le build iOS **1.0.0 (19)** déjà envoyé conserve l’ancien formulaire
`https://observatoire-photo.paris/elements/add`. Les réponses App Review et courriers archivés
qui le décrivent ne sont pas modifiés par cette migration du code source. Aucun nouveau build,
upload ni mise à jour OTA n’a été réalisé pour cette migration.

## Google Play — français

### Description courte (80 caractères maximum)

`Retrouvez et rephotographiez les points de vue historiques de Paris.`

### Description complète

Paris GO vous guide vers les photographies historiques de Paris pour reprendre aujourd’hui les
mêmes points de vue.

• Explorez le quadrillage historique du concours photographique de 1970.
• Repérez les vues encore à retrouver autour de vous.
• Comparez les archives et les reprises déjà publiées.
• Superposez la photographie de référence à la caméra pour retrouver le cadrage.
• Retrouvez automatiquement vos reprises dans Mes photos et, avec votre accord, dans votre galerie.
• Importez une photo choisie dans Photos ou Fichiers sans donner accès à toute votre photothèque.
• Préparez le formulaire officiel, puis vérifiez et envoyez vous-même votre contribution.

Vos prises de vue et vos balades restent sur votre téléphone. Paris GO ne demande aucun compte,
n’affiche aucune publicité et n’envoie aucune contribution automatiquement.

Les photographies de 1970 sont conservées par la Bibliothèque historique de la Ville de Paris.
Les données et reprises actuelles proviennent de l’Observatoire photo participatif des paysages
parisiens, animé par le CAUE de Paris.

## Déclarations de confidentialité des stores

### App Store Connect

Le formulaire officiel est une WebView intégrée. Tant que cet écran permet un dépôt, déclarer au
minimum comme collecte facultative par un tiers, pour la fonctionnalité de l’app :

- localisation précise ;
- photos ou vidéos ;
- autre contenu utilisateur (légende ou observation) ;
- coordonnées de contact si le formulaire officiel les demande.

Le 9 décembre 2026, la déclaration publiée dans App Store Connect indiquait le nom, l’adresse
e-mail, les photos ou vidéos, le contenu utilisateur et la localisation précise. Ces cinq types
sont déclarés comme liés à l’identité, utilisés pour le fonctionnement et sans suivi publicitaire.
Revoir cette déclaration si le formulaire, le candidat ou ses flux réseau changent.

### Google Play Data safety

Déclarer les données facultatives envoyées par l’utilisateur au formulaire de l’Observatoire :
photos, localisation précise, contenu utilisateur et éventuelles coordonnées de contact, utilisées
pour la fonctionnalité de l’application.

Déclarer aussi les données collectées par Google Maps SDK for Android pour fournir, mesurer et
améliorer le service :

- métadonnées d’appareil ou de requête ;
- adresse IP ;
- identifiant pseudonyme propre au SDK ;
- interactions avec la carte selon la configuration et l’usage ;
- diagnostics de plantage du SDK.

L’application ne comporte ni compte, ni publicité, ni SDK publicitaire. Les réponses exactes sur
le chiffrement, la suppression et le partage doivent rester cohérentes avec les politiques de
l’Observatoire et de Google Maps au jour de la soumission.
Référence technique à confronter à la version native embarquée :
[déclarations de données du Maps SDK for Android](https://developers.google.com/maps/documentation/android-sdk/play-data-disclosure).

## Vérifications avant la mise en production

- Vérifier la clé Google Maps sur l’application Android signée et installée depuis Google Play.
- Confirmer les pays de production, les contacts de review et les déclarations du binaire retenu.
- Documenter les droits d’utilisation des contenus tiers, y compris les usages dans les fiches.

### Accès à la production Google Play

Le test fermé **Alpha** de `fr.youplala.parisgo` a été publié en France le 9 décembre 2026 avec
le bundle **1.0.0 (4)**. La fiche comporte deux captures Android, une icône 512 × 512 et un visuel
1024 × 500. Le public cible déclaré est adulte et la classification du contenu en France est PEGI 3.
La Play Console affichait **0 testeur inscrit** le 12 décembre.

1. Ajouter à la piste Alpha les comptes Google des volontaires ou leur groupe Google, puis leur
   transmettre le [lien d’inscription](https://play.google.com/apps/testing/fr.youplala.parisgo).
   L’ajout à la liste donne accès au test. Chaque personne doit ensuite s’y inscrire.
2. Vérifier la carte et les pièces jointes sur un appareil Android avec le build distribué par
   Play. Faire remonter les retours des testeurs par la page d’assistance.
3. Réunir **12 testeurs inscrits sans interruption pendant 14 jours**. Conserver leurs retours
   et les corrections apportées pour la demande d’accès en production.
   [Conditions Google Play](https://support.google.com/googleplay/android-developer/answer/14151465?hl=fr).

## Candidat et validations natives

- **iOS** — EAS a envoyé **1.0.0 (19)** à App Store Connect le **3 décembre 2026** depuis
  **d17bf43** (`production`). Le 9 décembre, le build 19 est sélectionné sur la version App Store
  1.0.0 et figure dans le groupe interne TestFlight `Team (Expo)`.
  [Workflow](https://github.com/Youplala/parisgo/actions/runs/47131690308).
- **Android** — Le candidat du test fermé est **1.0.0 (4)**, produit par EAS depuis
  **3cd7fad** (`production`) et importé manuellement dans Play Console le 9 décembre. EAS
  a terminé la compilation après l’échec de la tentative d’envoi automatique, faute de
  compte de service Google configuré dans EAS. Le bundle 4 inclut le correctif des reçus
  [#39](https://github.com/Youplala/parisgo/pull/39).
  [Build EAS](https://expo.dev/accounts/youplala/projects/reprise/builds/554b08f7-af36-47f4-9447-0086c6a376ba).

- [x] Candidats retenus et références de build consignés ci-dessus.
- [ ] Inventaire du binaire : Expo/React Native, `expo-image-picker`, `expo-document-picker`,
  caméra, ajout Photos, `react-native-share`, `react-native-view-shot`, WebView et carte.
  Le dépôt utilise Expo 58 / React Native 0.88 ; vérifier les versions réellement embarquées.
- [ ] Vérifier les descriptions de permissions et les manifestes du binaire final. Le retrait de
  l’ancien indicateur ne prouve pas l’absence d’une clé native : `expo-location` peut encore générer
  `NSMotionUsageDescription`. Ne pas inventer de demande observée ni promettre sa disparition.
- [ ] Simulateur Mac/Xcode : modèle `[MODÈLE]`, OS `[OS]`, build `[BUILD]`, date `[DATE]`,
  navigation, revue/enregistrement automatique, Mes photos, import et formulaire fixture.
- [ ] iPhone physique : modèle `[MODÈLE]`, iOS `[IOS]`, build `[BUILD]`, date `[DATE]`, caméra,
  objectifs, paysage, position, refus/accord Photos, persistance après relancement, import Photos
  et Fichiers avec/sans GPS, pièces jointes et identité mémorisée/oubliée. Aucun dépôt fictif réel.
- [ ] Android physique : modèle/OS/build `[À RENSEIGNER]`, sélecteur privé, archives BHVP,
  carte Google Maps avec clé restreinte, ajout galerie, partage image + texte et pièces jointes.

La [vidéo envoyée pour le build 19](app-review/README.md) montre une partie de la recette iPhone.
Les cases ouvertes demandent encore une vérification dédiée. Les tests et l’export iOS JavaScript
ne valident pas les bibliothèques natives ; Expo Go ne remplace pas un development build.

## Recette TestFlight et publication App Store : gates distincts

| Étape | Conditions restant à vérifier manuellement | Statut de ce dossier |
| --- | --- | --- |
| Recette interne du dépôt | Candidat exact autorisé, contrôles natifs ci-dessus, parcours à blanc sans vrai dépôt | En attente ; aucun build ou upload lancé ici |
| Accès externe `caue` | Vérifier l’installation et la recette du build distribué sur appareil physique | Build 17 seul dans le groupe, zéro testeur au 12 décembre |
| App Store public | Décision d’Apple et confirmation des usages tiers encore ouverts | Build 19 resoumis le 9 décembre à 19 h 19 ; « Waiting for Review » confirmé le 12 décembre |

La première soumission iOS préparée utilise **1.0.0 (19)**. L’app n’intègre aucune mesure
d’audience : le raccordement PostHog
([#11](https://github.com/Youplala/parisgo/issues/11)) est abandonné depuis le 29 décembre 2026.
Si une mesure est ajoutée un jour, réexaminer la politique publique et les déclarations des deux
stores avant de soumettre son binaire.

Le 9 décembre, App Store Connect affichait une version destinée à la France, trois captures iPhone,
une publication manuelle et une classification **13+**. Le 12 décembre, les URL publiques de
confidentialité, d’assistance, de conditions et de sources répondaient HTTP 200. Le contenu de la
politique déployée correspondait au fichier du dépôt, avec l’information sur l’ouverture du
formulaire.

Suivi : [Roadmap](https://github.com/users/Youplala/projects/2),
[alignement publication #12](https://github.com/Youplala/parisgo/issues/12).
