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

Le dossier de préparation App Review (vidéo à produire, questions 2 à 7, brouillons de demandes) est dans
[`docs/app-review/`](app-review/README.md).

L’application ne nécessite aucun compte. La position est demandée lors d’une action de localisation
et la caméra à l’ouverture du viseur. Les nouvelles prises sont enregistrées automatiquement dans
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
`https://observatoire-photo.paris/elements/add`. Paris GO préremplit seulement certains champs
publics vides et prépare deux fichiers, archive puis photo actuelle. L’identité est préremplie
uniquement après choix de mémorisation locale ; le commentaire reçoit à l’envoi la signature
« Photo refaite avec Paris GO. ». Paris GO ne coche aucune case et ne soumet jamais le formulaire.
Les navigations non autorisées et les fenêtres secondaires sont bloquées dans l’application.

Les deux origines `observatoire-photo.paris` et `opppp.cartes.xyz` répondent HTTP 200 au contrôle du
30 novembre 2026. Le code utilise la première : une migration du formulaire exige une validation
dédiée de la navigation, des pièces jointes, du bridge et du reçu ; ce dossier n’en change pas l’origine.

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

## Déclarations de confidentialité à préparer

### App Store Connect

Le formulaire officiel est une WebView intégrée. Tant que cet écran permet un dépôt, déclarer au
minimum comme collecte facultative par un tiers, pour la fonctionnalité de l’app :

- localisation précise ;
- photos ou vidéos ;
- autre contenu utilisateur (légende ou observation) ;
- coordonnées de contact si le formulaire officiel les demande.

Ces données ne sont pas utilisées pour le suivi publicitaire. Revérifier les champs exacts du site
de l’Observatoire et les réponses de la console sur le candidat final, y compris l’identité
facultativement mémorisée et la signature publique. Ce document prépare la saisie ; il n’atteste
pas que les déclarations ont été enregistrées ou validées par Apple.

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

## Éléments restant à fournir

- clé `GOOGLE_MAPS_API_KEY` restreinte à l’identifiant Android et à la signature de production ;
- captures marketing iPhone et Android aux dimensions stores ;
- visuel Google Play 1024 × 500 ;
- confirmation des pays de distribution, de la catégorie et de la tranche d’âge ;
- saisie des coordonnées de contact de review dans les consoles ;
- confirmation des droits de contenu : les licences et attributions sont détaillées dans le README.

### Accès à la production Google Play

Le 9 décembre 2026, Play Console indique **0 tâche terminée sur 11** pour la fiche
`fr.youplala.parisgo` et **0 testeur inscrit en test fermé**. Le bundle 3 est accessible en
test interne.

1. Renseigner la politique de confidentialité, l’accès à l’application, les annonces, la
   classification du contenu, le public cible, la sécurité des données et les déclarations
   sur les applis gouvernementales, les fonctionnalités financières et la santé.
2. Saisir la catégorie, les coordonnées et la fiche française. Préparer l’icône 512 × 512,
   le visuel 1024 × 500 et au moins deux captures Android aux dimensions acceptées.
3. Créer le test fermé avec un bundle incluant le correctif des reçus, choisir les pays du test
   et partager le lien d’inscription avec les testeurs. Vérifier la carte et les pièces jointes
   sur un appareil Android avec le build distribué par Play.
4. Réunir **12 testeurs inscrits sans interruption pendant 14 jours**. Conserver leurs retours et
   les corrections apportées pour la demande d’accès en production.
   [Conditions Google Play](https://support.google.com/googleplay/android-developer/answer/14151465?hl=fr).

## Candidat et validations natives

- **iOS** — EAS a envoyé **1.0.0 (19)** à App Store Connect le **3 décembre 2026** depuis
  **d17bf43** (`production`). Le 9 décembre, le build 19 est sélectionné sur la version App Store
  1.0.0 et figure dans le groupe interne TestFlight `Team (Expo)`.
  [Workflow](https://github.com/Youplala/parisgo/actions/runs/47131690308).
- **Android** — EAS a produit l’AAB de versionCode **3** le **2 décembre 2026 (UTC)** depuis
  **facf979** (`production`). Ce workflow a tourné avec l’envoi désactivé. Le 9 décembre, Play
  Console affiche le bundle 3 comme actif en test interne. Cet AAB précède le correctif des reçus
  du formulaire
  [#39](https://github.com/Youplala/parisgo/pull/39).
  [Workflow](https://github.com/Youplala/parisgo/actions/runs/46760984171).

- [ ] Candidat retenu : version `[VERSION]`, build `[BUILD]`, commit `[SHA]`, profil `[PROFIL]`.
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

Ces cases sont **en attente pour le futur candidat**. Les tests et l’export iOS JavaScript ne
valident pas les bibliothèques natives ; Expo Go ne remplace pas un development build.

## Recette TestFlight et publication App Store : gates distincts

| Étape | Conditions restant à vérifier manuellement | Statut de ce dossier |
| --- | --- | --- |
| Recette interne du dépôt | Candidat exact autorisé, contrôles natifs ci-dessus, parcours à blanc sans vrai dépôt | En attente ; aucun build ou upload lancé ici |
| Accès externe `caue` | App Store Connect : traitement/conformité du build, éventuelle Beta App Review, affectation du build, lien public actif, éligibilité appareil/iOS et ouverture effective depuis TestFlight | Non vérifié ; un build EAS fini n’atteste pas l’accès |
| App Store public | Recette du candidat, dossier/vidéo, déclarations de confidentialité, droits documentés et gate #11 | En attente ; aucune soumission autorisée par ce dossier |

L’[issue #11](https://github.com/Youplala/parisgo/issues/11) autorise explicitement le TestFlight
de recette avant le raccordement PostHog ; elle bloque la publication App Store tant que les
événements privés ne sont pas visibles dans le projet dédié. Aucun SDK analytique n’est ajouté
ici et le code actuel n’en intègre pas. Traiter ce raccordement séparément : hôte EU, événements
manuels minimaux, identifiant d’installation anonyme, pas d’autocapture/replay/texte, aucune
identité, photo, coordonnée GPS ou URL du formulaire. Réexaminer alors politique, site et
déclarations stores avant d’affirmer l’absence d’analyse d’audience pour ce futur binaire.

La personne qui gère les consoles doit encore vérifier les URL configurées (HTTP **et contenu
publié**), le groupe `caue`, les captures, contacts, pays/catégorie/âge et la vidéo du candidat.
Consigner les réponses écrites CAUE/BHVP et les usages couverts (affichage, copie d’archive pour
le dépôt, partage/export), sans déduire une autorisation d’un partenariat ou d’un mail préparé.
Les brouillons dans `app-review/` ne prouvent ni un envoi de mail ni des droits acquis.

Suivi : [Roadmap](https://github.com/users/Youplala/projects/2),
[alignement publication #12](https://github.com/Youplala/parisgo/issues/12). La mise à jour de
ces documents ne solde pas #12 : politique publique déployée, contrôle de son contenu et
déclarations du binaire dans App Store Connect restent à prouver.
