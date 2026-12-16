# TASK-0227 — Voir l'historique du prix d'une annonce Le Parking

## Brief / Definition of Ready

- **Statut : approuvé en revue 2 le 16 décembre 2026 (Claude Opus 5.5 en dernier recours), livré pour intégration ; migration 010 et indicateur non appliqués.** Ouverte READY le 16 décembre 2026, P1, EPIC-001 J2/J3 (voie « Historique » du [registre acheteur](../../docs/product/BUYER_IMPLEMENTATION_2026-11-30.md)). Voie complète : migration SQL sur données réelles. Base `main@8055e60c`, cadrage sur la branche `t3/task-0227-0204-briefs`. Demande du propriétaire du 16 décembre : enchaîner la tâche.
- **Résultat acheteur** : sur la fiche d'une annonce Le Parking, voir si AutoFindex a observé une baisse ou une hausse de prix, de combien et depuis quand, sans confondre avec l'ancien prix affiché par le vendeur.
- **Contrat** : [ADR-0051](../../docs/decisions/ADR-0051-leparking-price-history.md). Il fait foi pour la donnée exposée, la fenêtre de droit, la vue SQL, les bornes et l'indicateur.
- **Dépendances acquises** : [TASK-0222](TASK-0222-leparking-continuous-collection.md) en service, premier cycle complet le 14 décembre ; [ADR-0045](../../docs/decisions/ADR-0045-leparking-observations.md) et [ADR-0050](../../docs/decisions/ADR-0050-leparking-collecte-continue.md) (observation sur changement, `withdrawn_at`) ; lecteur [TASK-0213](TASK-0213-leparking-catalogue.md) ; fiche, comparaison [0206](TASK-0206-direct-comparison.md) et bibliothèque [0208](TASK-0208-member-library.md) intégrées.
- **Exclusions** : alertes et notifications, évaluation de prix, Deal Score, historique véhicule, voie Leboncoin, toute action sur la base réelle ou les services.
- **Rôles** ([TEAM.md](../../TEAM.md)) : pilotage et intégration Claude Opus 5.5 (effort élevé). Développement GPT-6.3 Astra, Codex direct VPS, effort élevé, deux auteurs parallèles dans deux worktrees T3. Revue indépendante Gemini 4 Carbon (Antigravity), replis selon la charte. Rédaction des libellés : Gemini 4 Neon si le pilote la demande.
- **Ressources** : PostgreSQL 17 jetable par socket, ports loopback éphémères du harness, aucune base ni service réel. Budget inconnu ; changer d'hypothèse après deux échecs identiques sans information nouvelle.

## Contrat d'interface entre les lots

Route du lecteur privé, ajoutée à `services/private-catalog/catalog_reader.py` :

`GET /internal/leparking/lp-XXXXXXXX/historique`, sans paramètre de requête.

```json
{
  "points": [
    { "observed_at": "2026-12-03T08:12:44.120000+00:00", "price_eur": 18900 },
    { "observed_at": "2026-12-15T02:40:10.000000+00:00", "price_eur": 17500 }
  ],
  "first_seen": "2026-12-03T08:12:44.120000+00:00",
  "last_seen": "2026-12-15T02:40:10.000000+00:00",
  "truncated": false
}
```

- `points` : de 0 à 50 éléments, ordre chronologique croissant, deux points consécutifs n'ont jamais le même `price_eur` (`null` compris). `price_eur` est un entier positif ou `null`.
- `first_seen` et `last_seen` : ceux de l'annonce, en UTC ISO 8601, comme la fiche.
- `truncated` : `true` si des changements plus anciens existent au-delà des 50 retenus.
- Liste vide : annonce affichable sans changement de prix observé depuis le début de la permission (prix inchangé depuis au moins cette date).
- 404 `{"error":"not_found"}` : seulement si la fiche elle-même ne serait pas affichable (identifiant inconnu, annonce non éligible, retirée ou hors fenêtre de publication). 400 : chaîne de requête présente. 503 `{"error":"catalog_unavailable"}` : base indisponible ou délai de 300 ms dépassé.

Interface web : section « Historique du prix » de la fiche Le Parking, rendue si `AUTOFIND_PRICE_HISTORY=1`. L'absence ou l'échec de l'historique n'empêche jamais l'affichage de la fiche.

## Acceptation et vérification

| Critère observable | Contrôle / cas limite | Preuve attendue |
| --- | --- | --- |
| Changements seuls | Données de test : 18 900, 18 900, 17 500 → deux points ; observations antérieures à ADR-0050 répétées au même prix fusionnées ; passage prix → `null` → prix | Tests PostgreSQL du lecteur |
| Droit et retrait | Annonce retirée, non éligible, hors fenêtre de permission, observation antérieure au début de la permission ; fonction temporaire du lecteur (`pg_temp`, coût minimal, `RAISE NOTICE`) appliquée à la vue | 404 ou exclusion testés ; vue `security_barrier` sans fuite d'annonce retirée ; aucun droit du lecteur sur `observation`, `page`, `listing` |
| Bornes | 60 changements → 50 points récents et `truncated: true` ; délai dépassé → 503 sans casser la fiche | Tests lecteur et web |
| Performance | p95 < 300 ms côté SQL sur 2 millions d'annonces et 3 observations en moyenne, sur PostgreSQL jetable | Mesure consignée (`benchmark_leparking_history.py`) |
| Lecture acheteur | Liste vide : « Aucun changement de prix relevé par AutoFindex. » ; un seul point : « Prix inchangé depuis le … » ; plusieurs : variation totale (« Baisse de 1 400 € depuis le … »), liste datée des changements ; ancien prix vendeur affiché à part avec son libellé | Tests UI et captures |
| États | Chargement sans décalage de mise en page, historique indisponible, annonce retirée entre-temps (404 : « Cette annonce n'est plus disponible. »), liste vide distincte du retrait, indicateur absent (aucune section, aucune requête) | Tests UI Chromium et WebKit |
| Accessibilité | Liste ou tableau lisible sans graphique, ordre de lecture, texte agrandi à 200 %, clavier, lecteur d'écran (pas d'information portée par la seule couleur) | Captures 390 px et 1 440 px, contrôle axe |
| Non-régression | Fiche, favoris, comparaison directe, bibliothèque membre | Suites existantes vertes |

## Lots parallèles

| Lot | Fichiers attribués | Résultat |
| --- | --- | --- |
| A — lecteur et SQL | `connectors/leparking/migrations/010.up.sql`, `010.down.sql`, tests PostgreSQL du connecteur, `services/private-catalog/catalog_reader.py`, `services/private-catalog/test_leparking.py`, `services/private-catalog/fixtures/leparking/`, nouveau `services/private-catalog/benchmark_leparking_history.py`, section 010 de `docs/operations/CATALOG_DATABASE.md`, section « Lot A » de la validation | Route conforme au contrat, vue et droit, tests et mesure |
| B — interface | `apps/web/src/catalogue/reader.ts` (lecture et validation de la réponse), nouveau `apps/web/src/catalogue/price-history.ts`, nouveaux `apps/web/src/app/catalogue/[id]/price-history.tsx` et `.css`, intégration dans `parking-publication.tsx`, faux lecteur `apps/web/test/fixtures/private-catalog.mjs` et tests web associés, section « Lot B » de la validation | Section de fiche conforme, états, accessibilité, captures |

Les deux lots partent de la même base et ne modifient pas les fichiers de l'autre. Le lot B développe contre le faux lecteur, sur le contrat ci-dessus.

## Commandes et gates

Lot A : tests Python du lecteur et du connecteur sur PostgreSQL jetable (`connectors/leparking/test-postgres.sh`, `python -m pytest services/private-catalog`), mesure de performance, `pnpm secrets:check`, `git diff --check`. Lot B : lint, types, tests unitaires et navigateur de `apps/web` (Chromium et WebKit), build privé, `pnpm secrets:check`. Contrôles sérialisés dans chaque checkout. Gates CI finaux et intégration par le pilote.

## Exploitation et livraison

- Migration 010 réversible (`010.down.sql`), appliquée sur la base réelle seulement avec l'accord nommé du propriétaire, puis indicateur `AUTOFIND_PRICE_HISTORY=1` avec un second accord ou le même s'il les nomme tous deux.
- Journaux : statut et durée de la route, sans identifiant d'annonce ni prix.
- Validation : [TASK-0227](../../docs/validation/TASK-0227.md).
- Prochaine action : réalisation des lots A et B, revue indépendante, intégration par le pilote.
