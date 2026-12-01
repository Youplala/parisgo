---
status: accepted
---

# Conventional Commits en anglais, sans mention d'assistant, vérifiés en CI

Un dépôt public se lit par son historique, et plusieurs agents de code y écrivent en parallèle : on impose donc Conventional Commits en anglais, des branches `type/sujet` et la fusion en squash, et on interdit toute mention d'assistant de code (y compris les lignes `Co-Authored-By`), avec `scripts/lint-commit.mjs` appliqué par les hooks `.githooks/` et le workflow `conventions.yml` plutôt que par simple consigne. Gitmoji a été écarté : il n'apporte aucune information que les types ne portent déjà, et l'outillage (changelog, Dependabot, release-please) lit les types.
