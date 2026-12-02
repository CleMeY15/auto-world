# TASK-0212 — qualification du connecteur Le Parking

2 décembre 2026. GPT-6.2 Astra via Codex direct VPS. Branche empilée sur
`c9282d896487deb52ee0cb6cd3d2bda852c93fd4` (TASK-0211). Revue et exécution
sur la base du pilote en attente.

## Archive 001, mesure hors ligne

Depuis connectors/leparking, exécuter
`python archive_coverage.py "$HOME/.local/share/aw-leparking/archive"`.
La mesure suit les reçus par date, applique leur budget restant et conserve la
dernière observation admise de chaque identifiant distinct. Les pages répétées
vides sont ignorées. L'archive est privée et lue sur place. Mesure répétée après le tour de corrections 1 sur
5 371 identifiants distincts. **0 champ texte** des observations courantes
contient une entité HTML décodable (0,00 %). Anomalies de parsing JSON-LD ou de contradiction
détectées sur les observations admises : **0**. Le taux indique une valeur
non NULL. Pour sponsored il inclut les valeurs false.

| Champs | Renseignés | Taux |
|---|---:|---:|
| `source_listing_id`, `url`, `title`, `fuel`, `gearbox`, `postal_code`, `country`, `internal_id`, `brand`, `model`, `currency`, `published_on`, `category`, `engine`, `country_code`, `country_name`, `original_url`, `detail_url`, `sponsored`, `anomalies` | 5371 | 100.00 % |
| `mileage_km`, `region` | 5370 | 99.98 % |
| `year` | 5368 | 99.94 % |
| `price_eur` | 5363 | 99.85 % |
| `seller_site` | 5329 | 99.22 % |
| `version` | 5288 | 98.45 % |
| `photos` | 5235 | 97.47 % |
| `color` | 4408 | 82.07 % |
| `old_price_eur` | 1797 | 33.46 % |
| `seller_type` | 0 | 0.00 % |

Les images génériques locales sont exclues. Une route d'origine peut être
construite depuis l'identifiant contractuel ; le taux mesure les URL produites,
sans visite des redirections. Les pages détail et les galeries vendeur ne sont
pas collectées.

## Qualification HTTP

11 requêtes HTTP 200, dont un GET de la recherche générale, un GET du JavaScript
public index_twig.js et neuf POST à la racine. Fetcher seul, tentatives en série,
pause de 1,6 s, redirections désactivées. Réponses conservées hors dépôt dans
un dossier 0700 distinct de l'archive historique. Aucun défi ni 403/429.

Le formulaire fullreload envoie ajax et tab sous forme de chaînes JSON. Dans
le contexte et l'onglet actif, critere.id_marque et critere.id_pays sont des
tableaux d'identifiants **chaînes**. Pour les années, positionner
sliders.millesime.cur_min et cur_max sur les bornes inclusives en chaînes.
cur_page désigne la page demandée. La réponse restitue les filtres et
nb_results, y compris pour un résultat vide.

| Qualification Audi | Annonces |
|---|---:|
| Marque 13, tous pays | 885 027 |
| Allemagne, pays 1 | 174 230 |
| Allemagne, 1910–1999 | 3 010 |
| Allemagne, 1910–1954 / 1955–1999 | 0 / 3 010 |
| Allemagne, fenêtre de démonstration 1990–1999 | 2 553 |
| Segments générés sur cette fenêtre, 1990–1994 / 1995–1999 | 799 / 1 754 |

Le planificateur rejoué sur les trois réponses de la fenêtre 1990–1999 au
seuil 1 900 émet les deux dernières tranches sans capped. Les comptes enfants
totalisent 2 553. Sur les fenêtres 1990–1999 et 1990–1994, les pages 1 et 2
affichent la bonne sélection et 26 identifiants chacune. Les pages 2 apportent
respectivement 26 et 25 nouveaux identifiants. Le budget déduplique ce
chevauchement. La racine expose 30 marques avec comptes ; la planification
couvre les facettes exposées. Les annonces sans millésime ne sont pas
attribuables à une tranche d'années. Les comptes peuvent évoluer entre requêtes.

## Contrôles locaux

Depuis connectors/leparking avec le venv du pilote actif :

```console
$ ruff check .
All checks passed!
$ mypy --check-untyped-defs --ignore-missing-imports .
Success: no issues found in 11 source files
$ python -m compileall -q .
$ python -m unittest -q test_connector test_regressions test_full_listing
Ran 27 tests
OK
$ PG_TEST_IMAGE=67f41722b7a8 bash test-postgres.sh
Ran 6 tests
OK
```

Le test PostgreSQL insère des données 001 avant les deux applications de 002.
Sous les droits du writer, le premier réenrichissement modifie une observation
et le suivant zéro. Le quota initial est conservé. Un budget de un interrompt
une page de deux annonces ; la relance admet la seconde et termine le segment.
Le down conserve les trois lignes du catalogue. Le conteneur temporaire est
supprimé à la sortie.

Le tour 1 reproduit sur la révision relue le FileNotFoundError après expiration,
les exceptions HTTP et transport, le mauvais pays issu du JSON-LD et les
erreurs d’association du Vehicle. Le test du planificateur échoue aussi avec
l’ancienne version de segments.py sur un millésime maximal nul. La procédure
initiale du README laisse la table segment absente sur base neuve.

Les contrôles corrigés exercent le code de sortie et le statut SQL du run,
les reçus par tentative, les trois fins de segment (répétition, pagination
partielle, plafond 80), les réponses hors filtres et le curseur après refus
de quota. Le test de base neuve joue les migrations et droits du README.
Le scénario d’expiration conserve les dates du catalogue et l’observation
sans corps, enrichit la page conservée et rapporte une page manquante aux
deux passages.

Depuis la racine, `pnpm --filter @auto-world/source-registry lint` et
`pnpm --filter @auto-world/source-registry typecheck` sortent avec 0.
`pnpm --filter @auto-world/source-registry test` compile les paquets
vehicle-schema et source-registry et rapporte 85 tests réussis, zéro échec et
zéro exclusion. La procédure de migration, les commandes du premier lot, les
privilèges et le rollback se trouvent dans le README du connecteur.
