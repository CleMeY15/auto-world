# TASK-0217, lot C — bascule de la base réelle (4 décembre 2026)

Autorisation du propriétaire : « Lance le 1 et le 3. Tu coupes quand tu veux » (4 décembre 2026). Exécution : pilote Claude Opus 5.5. Procédure d'exploitation : [CATALOG_DATABASE](../operations/CATALOG_DATABASE.md).

## Résultat

La base `autoworld` est servie par `autofind-prod-postgres-1` (PostgreSQL 17.12, digest `97fb5337…`) sur `127.0.0.1:32782`, dans le volume dédié `autofind-prod_pgdata`. Le `system_identifier` 7705937668663697446 est conservé. Aucune configuration cliente n'a changé.

## Préparation

- Sauvegarde manuelle vérifiée du 3 décembre (41 tables, comptes identiques après restauration).
- Répétition sans coupure : `pg_basebackup` à chaud vers un volume jetable, démarrage de PostgreSQL 17.12 isolé du réseau, `system_identifier` et 41 tables présentes, 0 index invalide ; les seuls écarts de comptes portaient sur les tables Le Parking alimentées pendant la copie. Volume et conteneur de répétition supprimés.
- Choix de la copie physique : l'admission des lots Rust compare le `system_identifier` à une valeur fixe ; un dump/restauration l'aurait changé.

## Déroulé (UTC)

| Heure | Étape |
| --- | --- |
| 05:34:12 | Lancement du script ; attente de la fin du lot de collecte en cours |
| 05:37:14 | Lot 87 terminé ; collecte arrêtée pendant sa pause ; minuteurs suspendus |
| 05:37:44 | **Incident** : l'arrêt de `auto-world-prototype.service` arrête tout le projet de test, y compris le PostgreSQL de production. Le script échoue au comptage, relance les écrivains et s'arrête |
| 05:37:48 | La collecte relancée échoue aussitôt (code 1), sans écriture |
| 05:38:01 | Reprise manuelle : écrivains suspendus ; ancien cluster vérifié dans l'état `shut down` avec le bon `system_identifier` |
| 05:38:09 | Copie physique du volume (2,2 Go) |
| 05:38:24 | `autofind-prod-postgres-1` sain, 17.12, port 32782, même identité |
| 05:38:48 | Import Rust et admission des lots réussis sur la nouvelle base |
| 05:39:54 | Collecte Le Parking relancée (unité transitoire réinitialisée puis recréée) |
| 05:40:10 | Lecture du catalogue réussie sur son socket (présence et liste) |
| 05:40:40 | Prototype relancé sur son projet de test, ports aléatoires |

Indisponibilité de la base : environ 40 s. Écritures suspendues : environ 3 min pour la collecte, 1 min 30 pour les autres écrivains.

## Contrôles

- Lecteur du catalogue sur son socket : `/internal/leparking/presence` → 200 `{"present": true}` en 0,15 s ; liste Le Parking servie.
- **Comptes avant coupure non relevés.** Le fichier `counts-before-20261204T053412Z.txt` est vide : la base était déjà arrêtée par l'incident quand le script a voulu compter. L'égalité avant/après a donc été établie autrement, à partir de l'ancienne copie, figée à l'arrêt propre du cluster (état `shut down`). Le prototype, relancé ensuite sur cette copie, n'écrit pas dans les tables réelles.
- **Comparaison des 41 tables** relevée à 05:44 UTC, production contre ancienne copie. Les fichiers privés `~/.local/share/autofind-prod/counts-frozen-copy-20261204T0544Z.txt` (SHA-256 `e757dba5…babd90`) et `counts-prod-20261204T0544Z.txt` (SHA-256 `b0b665e3…01d79a`) contiennent les 41 paires. 36 tables sont identiques. Les 5 tables Le Parking diffèrent uniquement par les écritures reprises après la bascule :

  | Table | Ancienne copie | Production à 05:44 | Production limitée à l'avant-bascule |
  | --- | ---: | ---: | ---: |
  | `aw_leparking.listing` | 754 819 | 755 763 | 754 819 (`first_seen` < 05:38) |
  | `aw_leparking.monthly_quota` | 754 819 | 755 763 | 754 819 (annonces vues avant 05:38) |
  | `aw_leparking.observation` | 770 092 | 771 048 | 770 092 (pages observées avant 05:38) |
  | `aw_leparking.page` | 33 749 | 33 794 | 33 749 (`observed_at` < 05:38) |
  | `aw_leparking.run` | 164 | 165 | 164 (`started_at` < 05:38) |

  Le seul run postérieur a démarré à 05:40:07 UTC. Dans l'ancienne copie, aucun run, aucune page et aucune annonce ne date d'après 05:38, et le dernier run a démarré à 05:28:39. Restreinte à l'avant-bascule, la production reproduit exactement l'ancienne copie : aucune perte.
- Admission des lots (`autofind-catalog-auto`) réussie : contrôle d'identité de la base passé.

## Écart et correction

Le script supposait que l'arrêt du prototype ne touchait pas la base. Le contrôleur du prototype arrête pourtant tout son projet Compose, base comprise. Le garde-fou de comptage a empêché une copie incohérente ; la reprise s'est faite sur un cluster arrêté proprement. Ce couplage disparaît avec la séparation, et il est documenté dans [CATALOG_DATABASE](../operations/CATALOG_DATABASE.md).

## Points ouverts

- Copie figée des annonces réelles dans la base du prototype : purge à décider par le propriétaire.
- Lots A et B (sauvegarde quotidienne et restauration vérifiée) : en développement, cible `autofind-prod-postgres-1`.
- Copie des sauvegardes hors du VPS : destination à choisir par le propriétaire.
