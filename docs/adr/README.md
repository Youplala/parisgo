# Décisions d'architecture

Chaque décision coûteuse à défaire (modèle de données, format de stockage, nouveau service ou
SDK, politique de plateforme, conventions du dépôt) est consignée ici, dans la même PR que le
changement. Une ADR acceptée ne se modifie plus : une nouvelle ADR la remplace.

| N° | Décision | Statut |
| --- | --- | --- |
| [0001](0001-conventions-git.md) | Conventional Commits en anglais, branches `type/sujet` et fusion en squash, vérifiés en CI | Acceptée |
| [0002](0002-agents-proprietaires.md) | Agents de code propriétaires du dépôt, consignes et skills partagés | Acceptée |
| [0003](0003-retrait-paris-go.md) | Dépôt public `parisgo`, historique reconstruit, retrait de `Paris-GO` | Acceptée |

## Modèle

```markdown
# NNNN. Titre court

- Statut : proposée | acceptée | remplacée par NNNN
- Date : AAAA-MM-JJ

## Contexte

Le problème et les contraintes.

## Décision

Ce qui est décidé, sans ambiguïté.

## Conséquences

Ce qui devient plus simple, plus difficile, et ce qu'il faudra surveiller.
```
