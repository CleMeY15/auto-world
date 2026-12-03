# Validation TASK-0214 — 3 décembre 2026

Développement GPT-6.2 Astra via Codex direct VPS. Base TASK-0212
`84b02dd7`. Qualification manuelle avec 52 requêtes HTTP 200, Fetcher seul,
sériel, attente de 1,6 s avant chaque appel, redirections désactivées. Corps et
journal privés hors Git dans `~/.local/share/aw-leparking/qual214-Zj9KN5`.
La base partagée n’a reçu aucune écriture.

## Filtre et portée des comptes

Le POST public conserve dans `ajax.critere` et dans l’onglet actif
`id_marque:["13"]`, `id_pays:["1"]` et, pour A4 Avant, `id_modele:["266"]`.
Les deux bornes du millésime valent la même année. Le collecteur compare le
contexte complet renvoyé, le numéro de page et les bornes avant admission.

| Audi Allemagne | Compte parent | Modèles | Somme | Écart | Atteignables avant → après | Enfants > 1 900 |
|---|---:|---:|---:|---:|---:|---:|
| 2023 | 24 873 | 38 | 24 873 | 0 | 2 000 → 21 664 | 4 |
| 2026 | 20 762 | 38 | 20 762 | 0 | 2 000 → 19 963 | 2 |

La colonne atteignable somme `min(compte, 2 000)` sur les feuilles. Elle donne
la capacité théorique, avant doublons, cartes sponsorisées et évolutions du
site. Les POST enfants ont renvoyé 3 400 pour A4 Avant en 2023 et 2 694 pour
A3 Sportback en 2026, conformes aux facettes. Aucun contrôle « sans modèle »
dans les deux réponses parentes. Un écart positif demeure hors des enfants.

Dans l’archive du pilote, les deux réponses Allemagne 1955–1977 confirment
`cur_min=1955` et `cur_max=1977`. Chacune contient la même carte sponsorisée
affichant 2019. Le contrat porte sur le filtre répercuté par le site. L’année
importée reste celle de la carte. Ces deux pages ne permettent pas de conclure
à un décalage sur les annonces ordinaires.

## Marques et coût

La page générale fournit 30 comptes pour 14 632 113 annonces sur 16 035 811.
L’index public `/marque.html` fournit 517 marques distinctes, dont les 30.
Les liens `modeles/<slug>.html` identifient les slugs. La page publique
`/voiture-occasion/<slug>.html` expose le compte de recherche et l’identifiant.
Auburn donne 308 et 34 annonces. Lexus donne 79 et 107 451 annonces via le
libellé sélectionné et les paramètres littéraux des cartes. Les liens sortants
des cartes ne sont jamais visités.

Somme mesurée sur 58 marques distinctes (30 facettes générales et 28 pages de
marque hors top) = 14 962 305 / 16 035 811, soit **93,31 %**. Le solde de
1 073 506 comprend les marques non sondées et les divergences temporelles.
Les 459 autres comptes individuels dépassent le budget de qualification.
La CLI calcule la somme mensuelle complète au terme du plan des 517 marques,
avec son dénominateur courant. Les instantanés ne sont pas simultanés.

Le journal du plan Audi 002 contient 1 GET et **728 POST**, dont 1 de marque
et 223 sondes pour les sept pays prioritaires (FR 41, BE 17, DE 57, ES 41,
IT 41, CH 19, LU 7). Les deux POST de collecte appartiennent à un autre run.
Sur plan neuf, 003 lit les modèles dans la sonde annuelle existante. Sur plan
002, 003 resonde seulement les parents annuels plafonnés des pays demandés.

Estimation d’un plan neuf des sept pays au seuil de 1 900, une seule invocation.
Sur deux échantillons aléatoires (graine 214, noms triés dans chaque strate),
10 des 30 grandes marques ont 52 couples marque-pays à subdiviser, 18 des
487 autres en ont 4. Extrapolation = 30 × 52/10 + 487 × 4/18 ≈ 264 couples.
Avec 223/7 sondes par couple d’après Audi, plus 517 pages de marques, la page
générale et l’index, **environ 8 940 requêtes**, soit 3 h 43 de temporisation
minimale seule. La dispersion des tailles et l’étalonnage sur une seule marque
limitent la précision. Un second passage du même mois relit les pages communes
et réutilise les pays validés. Les sondes du pays interrompu peuvent être
répétées. Les reçus privés permettent de mesurer les tentatives effectives.

## Contrôles hors réseau

Depuis `connectors/leparking`, avec le venv du pilote activé.

```text
$ ruff check .
All checks passed!
$ mypy --check-untyped-defs --ignore-missing-imports .
Success: no issues found in 12 source files
$ python -m unittest -q test_regressions test_connector test_full_listing test_model_split
Ran 30 tests
OK
$ PG_TEST_IMAGE=67f41722b7a8 bash test-postgres.sh
Ran 7 tests
OK
```

Les contrôles couvrent les filtres modèle ignorés ou mal typés, l’identité
hors top 30, un écart de facettes, un modèle plafonné, les marqueurs de pays,
le redémarrage, la priorité configurable et le budget. Le test sous rôle writer
conserve le curseur parent et vérifie le rollback peuplé. Le script supprime
son conteneur et son volume. La revue indépendante de la PR reste à effectuer.

### Premier tour de corrections après la revue de e5611d59

Les fixtures de régression reproduisent sur la révision relue le ParserError
de l’index, le reçu manquant pour une marque ambiguë, le conflit SQL d’alias,
la priorité inconnue acceptée, les bornes vides dans l’URL et la création d’un
enfant de volume nul. Sur le correctif, la CLI classe chaque réponse et garde
dans `page` les reçus de découverte. Un alias reste dans `unresolved` lors
d’une reprise et les marques suivantes sont planifiées. Les droits 003 ont
été exercés sous les rôles lecteur et rédacteur de la base jetable.

Contrôles du tour 1 avec transport simulé et PostgreSQL sur socket privé :

```text
$ ruff check .
All checks passed!
$ mypy --check-untyped-defs --ignore-missing-imports .
Success: no issues found in 12 source files
$ python -m unittest -q test_regressions test_connector test_full_listing test_model_split
Ran 31 tests
OK
$ PG_TEST_IMAGE=67f41722b7a8 bash test-postgres.sh
Ran 10 tests
OK
```
