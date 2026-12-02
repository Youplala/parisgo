# Releases

Deux rythmes cohabitent dans le monorepo :

| Livrable | Publication | Version |
| --- | --- | --- |
| Site et Parisdle (`apps/web`) | continue : chaque changement fusionné sur `main` est déployé sur GitHub Pages | aucune |
| Relevé (`packages/data`) | quotidien, par `snapshot.yml` | aucune |
| App iOS et Android (`apps/mobile`) | releases versionnées, sur décision du propriétaire | SemVer, `vX.Y.Z` |

## Cycle d'une version de l'app

Les fusions qui touchent l’application mobile ou la configuration release-please lancent le
workflow Release. Les PR de site et de Parisdle sont publiées par le workflow GitHub Pages.

1. Chaque `feat` ou `fix` qui touche `apps/mobile/` alimente une **PR de release** tenue à jour
   par release-please (`chore: release X.Y.Z`). Elle monte la version dans
   `apps/mobile/package.json` et `app.json`, et complète `apps/mobile/CHANGELOG.md`.
2. **Fusionner cette PR** crée le tag `vX.Y.Z` et la GitHub Release avec les notes de version.
3. Le workflow `release.yml` prépare alors les builds EAS iOS et Android. Ils attendent
   l'**approbation du propriétaire** dans l'environnement GitHub `store` (notification GitHub,
   bouton « Review deployments », y compris depuis l'app mobile GitHub).
4. Une fois approuvés, EAS construit et envoie automatiquement :
   - iOS sur **TestFlight** (App Store Connect, app `6799068813`) ;
   - Android sur la **piste de test interne** du Play Store, en brouillon.

Les numéros de build sont incrémentés par EAS (`appVersionSource: remote`). La soumission à la
revue App Store ou la promotion vers la production du Play Store restent manuelles, dans les
consoles.

## Build ou envoi ponctuel

Actions → **Release** → *Run workflow* : choisir la plateforme et l'envoi aux stores. Le build
attend lui aussi l'approbation dans l'environnement `store`.

Le workflow exporte les fichiers versionnés du commit sélectionné, puis lance EAS en mode sans
Git. EAS attend un hash SHA-1 pour ses métadonnées Git. Le SHA-256 du dépôt figure dans le
résumé du job GitHub et dans le message du build EAS.

## Rôle des agents de code

- Ils ne fusionnent la PR de release et ne lancent `release.yml` que lorsque le propriétaire le
  demande explicitement.
- Ils n'approuvent jamais un déploiement de l'environnement `store` : ce clic est l'accord du
  propriétaire.
- Ils ne lancent pas `eas build` ni `eas submit` depuis leur machine.

## Mise en place (une seule fois)

À faire par le propriétaire, aucun de ces éléments ne doit être versionné :

1. **Jeton Expo** : sur expo.dev, créer un jeton d'accès (idéalement d'un utilisateur robot),
   puis l'ajouter comme secret `EXPO_TOKEN` de l'environnement `store`
   (Settings → Environments → store → Environment secrets).
2. **iOS** : dans `apps/mobile`, `eas credentials --platform ios` → configurer la clé API App
   Store Connect pour les soumissions, afin qu'EAS envoie sur TestFlight sans interaction.
3. **Android** : créer l'app dans la Play Console, y téléverser une première fois un AAB à la main
   (exigence de Google), puis enregistrer la clé de compte de service Google avec
   `eas credentials --platform android`.
4. **Variables EAS** : `GOOGLE_MAPS_API_KEY` dans l'environnement EAS `production`.

Tant qu'une plateforme n'est pas prête, lancer le workflow manuellement sur l'autre plateforme
seulement ; un build automatique de release échouera sur la plateforme non configurée sans bloquer
l'autre.
