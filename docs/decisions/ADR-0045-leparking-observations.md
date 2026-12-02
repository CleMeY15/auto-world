# ADR-0045 — Provenance et lecture Le Parking

Proposé pour TASK-0211. Le connecteur possède le schéma PostgreSQL `aw_leparking`. La seule interface de lecture destinée au futur catalogue est `catalogue`, une ligne par couple source et identifiant. Le prix absent vaut NULL. La première et la dernière observation sont des dates de capture. À date identique, l’UUID de page départage les observations courantes. Une ancienne page rejouée conserve la version la plus récente.

Le reçu de capture identifie une réponse HTTP dans une exécution. Le hash identifie les octets et permet leur déduplication sur disque. Un rejeu réutilise les UUID du reçu. Une capture ultérieure du même corps constitue une nouvelle observation datée.

La transaction de page réserve les identifiants distincts du mois UTC d’import sous verrou avant d’écrire les observations et l’état courant. Une annonce déjà comptée ce mois peut être actualisée au plafond. L’excédent refuse toute la page, tout en conservant sa preuve HTTP. Les absences ne déclenchent aucune suppression. Le rollback retire les objets dans l’ordre inverse des dépendances.

Le registre décrit la source par `full_reconciliation` : les pages sont des observations de catalogue, sans flux de tombstones. Une absence, même lors d’une collecte achevée, conserve la ligne existante. Le budget du lot compte chaque identifiant une seule fois entre toutes les recherches.
