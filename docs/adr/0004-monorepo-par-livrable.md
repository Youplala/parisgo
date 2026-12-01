---
status: accepted
---

# Monorepo npm workspaces, un dossier par livrable

L'app, le site avec Parisdle et le pipeline de données vivaient mêlés à la racine, avec deux dossiers de tests et des scripts de tous les usages. On les sépare en workspaces npm selon ce qui est livré et déployé : `apps/mobile` (stores, via EAS), `apps/web` (GitHub Pages, `public/` publié tel quel) et `packages/data` (relevé et code partagé), chacun avec son `test/`. Turborepo ou Nx ont été écartés : trois espaces de travail sans étape de build commune ne justifient pas un orchestrateur, et Expo gère nativement les workspaces npm.
