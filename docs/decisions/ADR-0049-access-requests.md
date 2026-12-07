# ADR-0049 — Demande d’accès nominatif

Décision du propriétaire du 7 décembre 2026. Amendement ciblé à [ADR-0035](ADR-0035-private-synthetic-web.md). Le formulaire public crée une identité inactive. Le propriétaire examine les demandes dans une interface Django réservée au personnel. Il peut approuver, refuser, révoquer ou effacer une identité sur demande. L’approbation donne l’accès membre existant. Le pilote attribue le rôle à Parisclement dans un terminal privé.

Une décision et sa notification sont enregistrées dans la même transaction SQLite. Un processus périodique expédie le courrier SMTP hors requête. Chaque approbation et refus génère un message. La notification administrative de demande est activée par défaut. Le fournisseur sera choisi à l’activation. Les actions exigent une connexion datant de moins de dix minutes afin de limiter l’exposition d’une session administrative laissée ouverte.

La demande et son compte refusés sont effacés après 30 jours. L’interface indique un contact de suppression choisi par le pilote. Le frontal conserve ses contrôles de session pour le produit. L’activation exige revue et accord distincts. [Procédure](../operations/PRIVATE_ACCESS.md).

Après la revue 1, l’état d’une demande est communiqué par e-mail. Une collision d’identifiant ou d’adresse produit la même réponse publique. La révocation est définitive pour l’identité concernée. Les demandes sans décision, refusées et révoquées expirent après le délai affiché, configurable par le pilote (30 jours par défaut).
