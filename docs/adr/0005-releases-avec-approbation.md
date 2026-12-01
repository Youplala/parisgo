---
status: accepted
---

# Releases de l'app par release-please, builds derrière une approbation humaine

Les agents de code ont un mandat de propriétaire, mais un build envoyé aux stores est externe, coûteux et visible par les testeurs. Les versions de l'app sont donc calculées par release-please à partir des Conventional Commits (PR de release, tag `vX.Y.Z`, GitHub Release), et chaque build EAS passe par l'environnement GitHub `store`, qui exige l'approbation du propriétaire. Le site et le relevé restent en déploiement continu, sans version. Des builds lancés sur chaque fusion ou depuis la machine d'un agent ont été écartés : aucun des deux ne garantit cet accord.
