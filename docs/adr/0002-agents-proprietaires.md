# 0002. Agents de code propriétaires du dépôt

- Statut : acceptée
- Date : 2026-12-01

## Contexte

Paris GO est développé avec plusieurs agents de code. Le propriétaire veut qu'ils agissent en
mainteneurs à part entière (décisions d'architecture, revue, fusion) plutôt qu'en exécutants qui
attendent une validation à chaque étape. Les consignes étaient jusque-là dispersées entre des
notes locales propres à chaque outil.

## Décision

- `AGENTS.md` est la source unique des consignes ; le fichier d'instructions propre à chaque
  outil se contente de l'importer.
- Les agents ont mandat de propriétaire : architecture, priorités, dépendances, réglages du
  dépôt, revue et fusion en squash des PR une fois les vérifications vertes. Les décisions
  coûteuses à défaire sont consignées dans `docs/adr/`.
- Restent soumis à l'accord du propriétaire humain : publications sur les stores, dépenses et
  services externes, suppression ou renommage de dépôts et migration des URL des apps
  installées, déclarations juridiques, secrets.
- Les procédures détaillées sont des skills partagés dans `.agents/skills/`, que lisent les
  outils qui les gèrent (lien `.claude/skills`) et que les autres ouvrent à la demande.

## Conséquences

- Les sessions repartent d'un contexte versionné plutôt que de mémoires locales.
- La qualité repose sur les garde-fous automatiques (tests, conventions, CI) et sur la
  définition de « terminé » d'`AGENTS.md` : ils doivent rester exigeants.
