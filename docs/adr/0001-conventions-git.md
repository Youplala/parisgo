# 0001. Conventions Git vérifiées en CI

- Statut : acceptée
- Date : 2026-12-01

## Contexte

Un dépôt public se lit d'abord par son historique. Sans règle outillée, les messages et les noms
de branches dérivent, surtout avec plusieurs agents de code qui travaillent en parallèle.

## Décision

- Messages, titres de PR et noms de branches en anglais (l'historique antérieur au
  2026-12-01 est en français), au format Conventional Commits, en-tête de 100 caractères au
  plus ; branches `type/sujet-en-kebab-case`.
- Aucune mention d'assistant de code dans les commits, branches, PR ou issues, ni ligne
  `Co-Authored-By` automatique.
- `scripts/lint-commit.mjs` porte ces règles, testées dans `tests/lint-commit.test.mjs`. Les hooks
  `.githooks/` l'appliquent en local (activés par `npm install`), le workflow `conventions.yml`
  sur chaque PR.
- Fusion en squash uniquement : le titre de la PR devient le commit sur `main`.

## Conséquences

- Un historique homogène qui se prête à un changelog généré.
- Les commits automatiques (instantanés, Dependabot) suivent la même convention.
- Les branches `dependabot/*` et les en-têtes `Merge`, `Revert`, `fixup!` sont tolérés.
