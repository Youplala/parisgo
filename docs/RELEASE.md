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
4. Après approbation, EAS compile les deux applications en profil `production`.
   Sur iOS, l’envoi à **TestFlight** reste automatique (App Store Connect, app `6799068813`).
   Sur Android, le workflow attend la fin de la compilation du **bundle AAB**. Une étape distincte
   envoie ce build précis sur la **piste interne** de Google Play, en brouillon.

Les numéros de build sont incrémentés par EAS (`appVersionSource: remote`). La soumission à la
revue App Store ou la promotion vers la production du Play Store restent manuelles, dans les
consoles.

## Build ou envoi ponctuel

Actions → **Release** → *Run workflow* : choisir la plateforme et l'envoi aux stores. Le build
attend lui aussi l'approbation dans l'environnement `store`.

Le workflow exporte les fichiers versionnés du commit sélectionné, puis lance EAS en mode sans
Git. EAS attend un hash SHA-1 pour ses métadonnées Git. Le SHA-256 du dépôt figure dans le
résumé du job GitHub et dans le message du build EAS.

## Reprendre un envoi Android sans recompiler

Si l’étape Google Play échoue, vérifier d’abord dans Play Console si le code de version est
déjà présent, y compris dans un brouillon. Dans ce cas, reprendre ce brouillon. Ne pas renvoyer
le même code de version.

Si le bundle manque, corriger la cause indiquée par EAS. Pour l’erreur
`Google Service Account Keys cannot be set up in --non-interactive mode`, vérifier
l’association du compte de service décrite ci-dessous. La signature Android et la clé Google
Maps ne permettent pas d’envoyer une application sur Google Play.

Pour réessayer l’envoi seul, copier l’**ID du build Android** depuis le résumé du job ou la
page EAS du build terminé. Dans **Actions → Release → Run workflow**, sélectionner
`android`, cocher `submit` et renseigner `android_build_id`. Le propriétaire approuve
toujours l’environnement `store`. Le workflow vérifie l’application, la plateforme, le profil,
la distribution et l’état du build avant l’envoi. Cette opération réutilise le bundle choisi
sans augmenter le code de version ni relancer iOS. Laisser le champ vide pour une compilation
normale. Relancer le job initial en entier déclencherait une nouvelle compilation.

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
3. **Android** — Dans le projet Expo `@youplala/reprise`, ouvrir **Credentials → Android →
   fr.youplala.parisgo → Service credentials**. Associer une clé de compte de service sous
   **Google service account key for Expo Submit**. Ce compte doit avoir accès à Paris GO et le
   droit de publier sur les pistes de test dans Play Console. Privilégier la clé déjà prévue pour
   cette application. Une clé présente sur le compte Expo doit aussi être associée à l’identifiant
   Android de l’application. Ne pas ajouter son JSON au dépôt ni aux journaux.
   Voir le [guide Expo Submit pour Android](https://docs.expo.dev/submit/android/).
4. **Variables EAS** : `GOOGLE_MAPS_API_KEY` dans l'environnement EAS `production`.

Pour construire sans envoyer, lancer manuellement **Release** avec `submit` décoché.
Un échec de l’envoi Android reste visible dans la CI et ne bloque pas la livraison iOS.
