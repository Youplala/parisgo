# Dossier App Review — prochain candidat Paris GO

Préparation actualisée le 30 novembre 2026, en réponse au dossier historique « Guideline 2.1
Information Needed ». Les anciennes références de builds et de vidéo ne prouvent pas l’état du
prochain candidat. Ne coller aucun texte à trous dans App Store Connect.

EAS confirme l’envoi du build iOS **1.0.0 (19)** à App Store Connect le **3 décembre 2026**,
depuis le commit **d17bf43**, profil `production`. Le 9 décembre, le build 19 est sélectionné pour
la version 1.0.0 et figure dans le groupe interne TestFlight `Team (Expo)`. L’envoi App Store
précédent reste en état « Unresolved Issues ». Apple demande une vidéo de l’app sur un iPhone
physique sous le dernier iOS ainsi qu’une réponse dans App Store Connect.
[Workflow GitHub Actions](https://github.com/Youplala/parisgo/actions/runs/47131690308).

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

Le propriétaire a retenu **1.0.0 (19)** pour la première soumission et reporté le raccordement
[PostHog #11](https://github.com/Youplala/parisgo/issues/11) après la première publication le
9 décembre 2026. Le groupe externe `caue` affiche encore **1.0.0 (17)**. Pour la vidéo du build
19, utiliser le groupe interne `Team (Expo)`.

## Avant la réponse à Apple et la publication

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

Les validations du prochain candidat, la vidéo, les vérifications de console et les confirmations
de droits restent **en attente** dans ce dossier. Aucune soumission, aucun mail ni aucune
distribution n’est déclenché par ces instructions de préparation.
