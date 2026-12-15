# Réponse App Review — refus 5.1.1(iv) du 15 décembre 2026

Soumission `da92c1d3-6598-45b6-8a78-dbcf46db9175`, version 1.0.0 (19), examinée sur iPad Air
11 pouces (M3). Apple demande qu’un message affiché avant une demande d’autorisation mène toujours
à cette demande : le bouton « Explorer sans localisation » permettait de l’éviter.

## Avant d’envoyer

1. Lancer le workflow **Release** depuis `main` pour iOS seulement, avec envoi, puis approuver
   l’environnement `store`. La version reste 1.0.0 ; seul le numéro de build augmente.
2. Installer ce build depuis TestFlight sur un iPhone, après avoir supprimé l’app, et vérifier :
   - accueil : « Continuer » est la seule action de la dernière page et ouvre la demande de position ;
   - refus : l’app s’ouvre sur Paris et reste utilisable ;
   - premier « Refaire cette photo » : la demande de caméra apparaît directement ;
   - caméra refusée : l’écran propose les Réglages ou l’import ;
   - « Contribuer à l’Observatoire » : le formulaire se charge. Ne rien envoyer.
3. Dans App Store Connect, version 1.0.0 : remplacer le build 19 par le nouveau, mettre à jour les
   notes d’examen avec le texte ci-dessous, puis enregistrer.
4. Remplacer `[BUILD]`, répondre dans le fil App Review, puis renvoyer la version à l’examen.

## Réponse à coller dans le fil

> Hello,
>
> Thank you for the detailed feedback. We have fixed this issue in build 1.0.0 ([BUILD]).
>
> **Location.** The last onboarding page explains why location is useful. The button that let
> users skip the request (“Explorer sans localisation”) has been removed. The only action on this
> page is now “Continuer”, and it always opens the system location request. If the user declines,
> the app opens normally, centred on Paris, and does not ask again. If the user later taps the
> location button, a short notice offers a link to the Settings app.
>
> **Camera.** We applied the same principle to the camera. The custom screen that came before the
> camera request has been removed: the system request now appears directly when the user first
> opens the viewfinder. After a refusal, the app offers a link to Settings or the option to import
> an existing photo.
>
> This build also updates the address of the official contribution form, which its operator has
> moved to https://opppp.cartes.xyz/elements/add. It is linked from the campaign website,
> https://observatoire-photo.paris/. The address in our previous notes no longer works. Please do
> not submit a fictitious contribution, as the form is live.
>
> To check the location change: delete and reinstall the app, open it, tap “Passer”, then
> “Continuer”.
>
> Best regards,
> Élie Brosset

## Passage à remplacer dans les notes d’examen

> Location: the last onboarding page explains the use of location; its only action, “Continuer”,
> always opens the system request. The app remains usable if the user declines. Camera: the system
> request appears directly when the viewfinder is first opened. The official contribution form is
> now at https://opppp.cartes.xyz/elements/add (moved by its operator). Please do not submit a
> fictitious contribution.

Retirer des notes toute mention de l’ancienne adresse
`https://observatoire-photo.paris/elements/add`, qui répond HTTP 404.

## Vérifications faites

Le 15 décembre 2026, build de développement avec le code corrigé, sous iOS 27.0 :

- **iPad Air 11 pouces (M3), simulateur** : accueil, demande de position, refus, accès à l’app,
  lien vers les Réglages.
- **iPhone 18 Pro, simulateur** : accord et refus de la position, accueil et carte, viseur de
  démonstration, revue, chargement du formulaire officiel sans envoi.
- **En attente sur iPhone physique** : demande de caméra, que le simulateur ne peut pas afficher,
  et recette du build TestFlight.
