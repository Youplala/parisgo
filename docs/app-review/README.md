# Dossier App Review — Paris GO 1.0.0 (19)

EAS confirme l’envoi du build iOS **1.0.0 (19)** à App Store Connect le **3 décembre 2026**,
depuis le commit **d17bf43**, profil `production`. Il figure dans le groupe interne TestFlight
`Team (Expo)`.
[Workflow GitHub Actions](https://github.com/Youplala/parisgo/actions/runs/47131690308).

## Échanges avec App Review

- Le 9 décembre, la réponse à la demande 2.1 et la vidéo du build TestFlight 19 ont été envoyées
  dans le même fil App Review. La vidéo a été tournée sur un iPhone 13 Pro sous iOS 27.0.1.
  Elle montre le lancement, la prise de vue, l’ajout aux Photos et l’ouverture du formulaire
  officiel avec les aperçus des pièces jointes. Aucun dépôt fictif n’a été envoyé.
- Les notes d’examen détaillées ont été enregistrées sur la version 1.0.0. Une pièce justificative
  relative aux droits des archives a aussi été jointe au fil. Les usages de partage, d’export et
  de promotion restent à confirmer avant publication.
- Apple a demandé de soumettre un build pour reprendre l’examen. Le build 19 a été resoumis le
  9 décembre à 19 h 19. App Store Connect affichait **Waiting for Review** le 12 décembre 2026.
- Le 15 décembre, Apple a refusé le build 19 au titre de la règle **5.1.1(iv)** : la page d’accueil
  qui précède la demande de position permettait de l’éviter. La correction, la réponse à envoyer et
  les vérifications restantes figurent dans [REPONSE-5.1.1-IV.md](REPONSE-5.1.1-IV.md). Le build 19
  ouvre aussi l’ancienne adresse du formulaire, qui répond HTTP 404 : il faut un nouveau build.

La demande 2.1 spécifiait le dernier iOS. La version utilisée figure dans la réponse à Apple.
Le contrôle des parcours de signalement, d’import et de partage reste distinct de la vidéo envoyée.

## Avant la recette

- [ ] Identifier le candidat réel : version `[VERSION]`, build `[BUILD]`, commit `[SHA]`,
  profil `[PROFIL]`, date `[DATE]`. Un nouveau build exige une autorisation de diffusion dédiée.
- [ ] Faire les contrôles automatisés et natifs de [PUBLICATION.md](../PUBLICATION.md), en
  distinguant simulateur et appareils physiques. Relever les versions des bibliothèques natives
  et les permissions effectivement présentes ; ne pas les déduire d’un export JavaScript.
- [ ] Dans App Store Connect, vérifier traitement du build, conformité, éventuelle Beta App Review,
  affectation à `caue`, lien public actif et installation TestFlight réellement possible.
- [ ] Vérifier Mes photos, l’enregistrement automatique, le sélecteur privé Photos/Fichiers,
  la date/GPS de l’import séparés du fichier ré-encodé, la copie Photos en ajout uniquement,
  le partage et le formulaire sans dépôt réel. Relever modèle, OS, build et résultat.

Le propriétaire a retenu **1.0.0 (19)** pour la première publication le 9 décembre 2026. Le
raccordement PostHog ([#11](https://github.com/Youplala/parisgo/issues/11)), d’abord reporté, est
abandonné depuis le 29 décembre 2026. Le groupe externe `caue` contenait uniquement le build **1.0.0 (17)** et zéro
testeur le 12 décembre. Le build 19 était marqué comme traité dans TestFlight.

## Pour une prochaine réponse à Apple

1. Documenter les droits réellement obtenus, leurs dates et les usages couverts. Les fichiers
   [MAIL-CAUE.md](MAIL-CAUE.md) et [MAIL-BHVP.md](MAIL-BHVP.md) sont des **brouillons**,
   à adapter au contexte ; leur envoi et les réponses sont à confirmer. Ils ne constituent pas
   des autorisations.
2. Vérifier le contenu effectivement déployé du site et ses liens sous
   `https://youplala.github.io/parisgo/` (confidentialité, support, conditions, sources), puis
   les URL saisies dans App Store Connect. Un HTTP 200 seul ne prouve pas la mise à jour du contenu.
3. Filmer le **candidat retenu** sur iPhone physique selon
   [SCRIPT-ENREGISTREMENT.md](SCRIPT-ENREGISTREMENT.md), avec modèle/iOS/build réellement observés.
4. Compléter [REPONSE-APP-STORE-CONNECT.md](REPONSE-APP-STORE-CONNECT.md) et joindre la vidéo
   réelle. Vérifier les sept réponses et les déclarations de confidentialité sur le binaire final,
   en tenant compte de tout raccordement analytique intervenu depuis cette préparation.

Utiliser le modèle de réponse comme aide à la saisie et renseigner les champs avec les résultats
effectivement observés sur le candidat concerné.
