# TASK-0175 — Calculer la mise plafond d’un lot fictif

Responsable développement web. Validation locale sur fixtures, revue et livraison confiées au coordinateur. Base `origin/main@048e9109`.

## Objectif et dépendances

Depuis Outils dans la démo, déterminer le plus grand palier en dollars qui respecte le budget tout compris en euros. Cette première tranche met en œuvre la [piste acheteur n° 2 de TASK-0133](TASK-0133-frise-accueil.md) dans le parcours synthétique existant. Les contrats applicables sont [l’isolation de la démo](../../docs/decisions/ADR-0016-synthetic-web-flow.md), [la préparation des règles fiscales](../../docs/decisions/ADR-0019-fiscal-rule-versioning-readiness.md), [le guide officiel](../../docs/decisions/ADR-0024-official-registration-guide.md), [PRODUCT_UX](../../docs/PRODUCT_UX.md) et la [définition de Done](../../docs/DEFINITION_OF_DONE.md).

## Critères et parcours

- Ouvrir « Mise plafond » dans Outils. Lire l’exemple, modifier le budget et les quatre devis en euros. Le résultat présente la mise en USD, sa commission, le sous-total en USD, sa conversion, les frais fixes et le total en EUR.
- Pour le lot fictif USD-01 v1, le premier palier et chaque incrément valent 100 USD. La commission vaut 5 %. Un dollar vaut 0,90 EUR. Avec 550 EUR de frais et un budget de 10 000 EUR, la mise plafond vaut 10 000 USD. Le palier de 10 100 USD coûterait 10 094,50 EUR.
- Distinguer un zéro explicite, un poste inconnu, une saisie invalide et un budget inférieur au premier palier. Retirer immédiatement le plafond périmé et identifier chaque poste à corriger. Calcul en centimes entiers, borné à 12 chiffres avant le séparateur et 2 après.
- Une fois la page chargée, le calcul fonctionne hors ligne. Le barème reste consultable au clavier. Sans JavaScript, l’exemple reste en lecture seule. Les saisies ne quittent pas la page.
- Le catalogue privé reste séparé. Aucun prix officiel, calcul fiscal, accès aux enchères, ordre de mise, service, stockage ou collecte.

[Preuve locale, contrôles de la formule, rendus et retour arrière](../../docs/validation/TASK-0175.md).
