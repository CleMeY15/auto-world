# TASK-0210 — Calculer le coût de la carte grise d'un véhicule d'occasion

P1, jalon M2 « Connaître le vrai coût ». Voie complète : règle fiscale. Statut au 2 décembre 2026 :

- **Étape A — ACCEPTÉE** le 2 décembre 2026 : sources officielles, 53 cas de référence et [ADR-0044](../../docs/decisions/ADR-0044-registration-cost-engine.md), rédigés par GPT-6.2 Sol. Après une première revue CHANGES_REQUIRED (fait générateur CPI, territoire), la revue d'Astra sur `eed65c56` est PASS, avec les 53 totaux recalculés. Intégrée par la PR 367. Elle satisfait ADR-0019.
- **Étape B — ACCEPTÉE** le 2 décembre 2026 : paquet `packages/fiscal-rules` et calculateur `/carte-grise` (PR 368), développés par GPT-6.2 Sol. Quatre revues d'Astra ont validé les règles, les 53 golden, le CPI et le territoire, L. 161-5, la majoration IDF, le non-cumul HdF, la P.6, l'API, le fr-FR et les liens partagés (refus global des liens contradictoires). Le dernier défaut (lien d'évitement) a été corrigé par le pilotage, puis vérifié par Gemini 4 Carbon (PASS), à la demande du propriétaire.
Pilotage : Claude Opus 5.5. Développement de l’étape B : GPT-6.2 Sol dans un worktree T3 dédié. Revue : GPT-6.2 Astra (architecture, plus fidélité aux sources officielles). Charte : [TEAM.md](../../TEAM.md).
Base : branche de la révision du 2 décembre (PR 364). Branches : `feat/task-0210a-registration-sources` (étape A), puis `feat/task-0210-registration-cost-engine` (étape B).

## Résultat utilisateur

Sur la page `/carte-grise`, l'acheteur d'une voiture d'occasion déjà immatriculée en France indique sa région, la puissance fiscale, l'énergie et la date de première immatriculation. Il obtient en moins d'une seconde le coût du certificat d'immatriculation, décomposé taxe par taxe. Chaque montant est relié à sa règle, à sa source officielle et à sa date d'effet. Si une donnée manque ou si un cas sort du périmètre, le poste reste visible comme « non calculé », avec sa raison. Le lien vers le simulateur officiel de Service Public est conservé, pour vérification.

Ce moteur est le premier consommateur exécutable demandé par [ADR-0019](../../docs/decisions/ADR-0019-fiscal-rule-versioning-readiness.md). Il complète [ADR-0024](../../docs/decisions/ADR-0024-official-registration-guide.md) sans le remplacer : le guide reste disponible.

## Périmètre V1

- **Corridor** : changement de titulaire d'une voiture particulière (genre VP) d'occasion déjà immatriculée en France, acquise par un particulier, en France métropolitaine (13 régions). Les DROM, l'import, le neuf, les utilitaires, les professionnels et les véhicules de collection sont des cas « hors périmètre » explicites.
- **Postes** : taxe régionale (tarif du cheval fiscal par région, exonérations et abattements régionaux selon l'énergie et l'âge), taxe fixe de gestion et redevance d'acheminement. Les autres postes (malus CO₂, malus au poids, taxe sur les véhicules de société) restent signalés comme non applicables au corridor, avec leur raison.
- **Paquet `packages/fiscal-rules`** : règles en données versionnées (identifiant, territoire, `effective_from`/`effective_to` en dates civiles inclusives, source officielle avec URL, article ou délibération, date de consultation et extrait). La sélection est déterministe par date de l'événement taxable ; trou, chevauchement ou règle manquante donnent « non calculé », jamais une valeur par défaut. Les montants sont des centimes entiers, et les arrondis suivent le texte officiel.
- **ADR-0044** : contrat du moteur (identité des règles, sélection temporelle, sorties « calculé / non calculé / hors périmètre », provenance, politique de mise à jour et de péremption des sources).
- **Interface** : la page `/carte-grise` gagne le calculateur, au-dessus du guide existant. Le formulaire est court et lisible sur mobile, la décomposition se déplie progressivement, et le résultat peut être copié et partagé par lien sans données personnelles.

## Étape A — livrables

**Statut** — livré pour revue le 2 décembre 2026. **Fournisseur effectif** — Codex GPT-6.2 Sol (effort élevé). Les 13 tarifs courants sont établis. Les dates, actes ou interprétations qui restent à confirmer figurent dans le dossier.

1. [Dossier des sources officielles](../../docs/fiscal/registration-fr-sources.md) : pour chaque poste et chaque région métropolitaine, la valeur, l'URL officielle, l'article ou la délibération, l'extrait cité, la date de publication, la date d'effet et la date de consultation. Les questions d'interprétation restent ouvertes et visibles.
2. [ADR-0044](../../docs/decisions/ADR-0044-registration-cost-engine.md) : contrat du moteur. L'événement taxable qui sélectionne la version du tarif doit y être établi à partir des textes, pas supposé (par exemple la date de délivrance du certificat). Il précise aussi la granularité en dates civiles, l'inclusivité des bornes, l'identité des règles, le comportement en cas de trou ou de chevauchement, les sorties « calculé / non calculé / hors périmètre », la politique de péremption et de mise à jour, et l'audit de bout en bout (source → version → résultat).
3. [Cas de référence calculés à la main](../../docs/fiscal/registration-fr-reference-cases.md) : au moins deux par région, plus les cas limites. Ils serviront de tests « golden » à l'étape B.
4. Revue Astra du dossier et de l'ADR, avec revérification d'un échantillon de sources ligne par ligne.

## Règles de sourçage (non négociables)

- Chaque valeur vient d'une source officielle consultée pendant la tâche : Légifrance (Code des impositions sur les biens et services), service-public.fr, impots.gouv.fr, ANTS, délibérations ou pages officielles des conseils régionaux. Aucune valeur ne vient de la mémoire d'un modèle, d'un comparateur commercial ou d'un site d'information.
- Une région dont le tarif en vigueur ne peut pas être établi par une source officielle reste « non calculé » pour cette région.
- Le fichier de règles consigne, pour chaque valeur, l'URL, l'extrait cité et la date de consultation. Le relecteur doit pouvoir revérifier chaque ligne.

## Acceptation de l'étape B

| Critère | Contrôle | Preuve |
| --- | --- | --- |
| Exactitude | Au moins deux cas de référence par région et par cas limite (véhicule électrique ou hybride, plus de 10 ans, changement de tarif au 1er janvier ou en cours d'année), calculés à la main depuis les sources citées | Tests unitaires `golden` |
| Bornes temporelles | Veille et jour d'effet d'un changement de tarif ; date future au-delà des règles connues → « non calculé » | Tests |
| Abstention | Puissance fiscale absente, énergie inconnue, région non sourcée, corridor hors périmètre | Tests et états UI |
| Provenance | Chaque poste calculé affiche sa source, son article et sa date d'effet ; chaque règle du paquet a une source vérifiable | Test structurel, plus revue de sources ligne par ligne |
| UI | États vide, saisie partielle, résultat, partiel avec postes non calculés, hors périmètre et hors ligne (le calcul est local). Clavier, lecteur d'écran, contraste AA, texte à 200 % | Captures 390 px et 1280 px en clair et sombre ; tests navigateur |
| Performance | Calcul < 5 ms ; aucun aller-retour réseau | Mesure consignée |
| Gates | Contrôles finaux communs de [DEVELOPMENT_WORKFLOW](../../docs/DEVELOPMENT_WORKFLOW.md#vérification-et-ressources), dont `pnpm run audit:dependencies` | `docs/validation/TASK-0210.md` |

## Exploitation et retour arrière

Pas de service ni de donnée serveur. Une alerte de péremption apparaît dans le résultat lorsque la règle la plus récente d'un territoire a plus de 12 mois sans nouvelle consultation. Retour arrière : revert de la PR ; le guide officiel reste en place.
