# Politique de sécurité

## Versions prises en charge

Seule la dernière version publiée de l'application et la branche `main` reçoivent des
correctifs de sécurité.

## Signaler une vulnérabilité

Merci de **ne pas ouvrir d'issue publique** pour une faille de sécurité.

Utilisez le [signalement privé de GitHub](https://github.com/Youplala/parisgo/security/advisories/new)
(onglet *Security* → *Report a vulnerability*). Décrivez :

- la partie concernée (application iOS/Android, site, workflow, script de données) ;
- les étapes pour reproduire et l'impact constaté ;
- la version de l'app ou le commit testé.

Vous recevrez un accusé de réception sous sept jours. Le correctif est publié dès que possible,
et votre contribution est créditée si vous le souhaitez.

## Périmètre particulièrement sensible

- la WebView du formulaire officiel : autorisation de navigation et des pièces jointes ;
- le garde-fou vie privée de l'ingestion (`scripts/privacy-guard.mjs`) et les instantanés
  publiés dans `assets/data/` ;
- les workflows GitHub Actions qui écrivent dans le dépôt.

Le formulaire et les données de l'Observatoire photo participatif appartiennent au CAUE de
Paris : signalez-leur directement les problèmes qui concernent leur site.
