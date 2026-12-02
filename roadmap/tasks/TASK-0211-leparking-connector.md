# TASK-0211 — Import privé Le Parking

**État** Revue indépendante approuvée (Gemini 4 Carbon, tours 2 et 3). Premier lot réel importé le 2 décembre 2026. Développement par GPT-6.2 Astra, Codex direct VPS ; correction de pagination et exploitation par Claude Opus 5.5 (pilote).

**Objectif** Alimenter le futur catalogue depuis les résultats marque/modèle publics avec une archive vérifiable, un prix inconnu nullable, une identité source stable et un quota mensuel UTC transactionnel.

**Dépendances et décision** Le registre V1 porte l’identité `src_leparking_fr`. Le lecteur expérimental TASK-0148 fournit la grammaire des cartes. Selon la déclaration du propriétaire du 2 décembre 2026, ADS4ALL autorise la collecte et l’import dans le catalogue dans la limite de 800 000 annonces par mois. La déclaration est le justificatif disponible. Aucun document d’accord n’a été communiqué. La mise en service et les privilèges PostgreSQL sont sous responsabilité du pilote.

**Périmètre et critères** Collecter en série par HTTP, archiver chaque réponse, arrêter sur refus ou défi, extraire uniquement les cartes non ambiguës et plafonner le lot à 5 000 annonces par défaut. Un rejeu identique ajoute zéro ligne. Un dépassement refuse la transaction d’annonces entière. Une exécution partielle préserve le stock précédent. Le lecteur catalogue utilise la vue définie par ADR-0045.

**Validation** Fixtures synthétiques pour cartes, doublons, contradictions, blocage et navigation. Migration montante et descendante, rejeu, limite mensuelle et état courant sur PostgreSQL 17 éphémère. Vérifications et limites dans la [fiche de validation](../../docs/validation/TASK-0211-leparking.md).

**Rollback** Le pilote suspend les lots, sauvegarde les observations à conserver puis applique la migration descendante. Le README documente les privilèges, la rétention et la première collecte. La qualification de la pagination réelle et la revue indépendante précèdent le lot de 5 000.

Tour de corrections 1 après la revue Gemini 4 Carbon de `031c94d0`. B1, I1–I3 et M1–M3 traités par GPT-6.2 Astra via Codex direct VPS. Tests hors ligne et PostgreSQL jetable consignés dans la fiche de validation. En attente de relecture de la nouvelle révision.

Tour 3 : correction `24802940` de la pagination réelle par le pilote, approuvée par Gemini 4 Carbon. Lot réel : 5 000 annonces distinctes, dont 4 844 nouvelles, 5 371 au total en base. Détails et points ouverts dans la fiche de validation.
