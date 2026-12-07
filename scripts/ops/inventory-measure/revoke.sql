\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog;
DO $$
BEGIN
  IF current_database() <> 'autoworld' THEN
    RAISE EXCEPTION 'Base autoworld requise';
  END IF;
END $$;

REVOKE SELECT ON aw_leparking.catalog_current, aw_leparking.catalog_choices,
  aw_leparking.catalogue, aw_leparking.catalog_refresh_metrics, aw_leparking.run,
  aw_leparking.page, aw_leparking.observation, aw_leparking.brand_plan,
  aw_leparking.country_plan, aw_leparking.segment FROM aw_inventory_measure;
REVOKE USAGE ON SCHEMA aw_leparking FROM aw_inventory_measure;
REVOKE CONNECT ON DATABASE autoworld FROM aw_inventory_measure;

-- Tout doit déjà être retiré. Un objet possédé, un grant tiers ou une session
-- encore active impose d'examiner la dérive avant de toucher à quoi que ce soit.
DO $$
DECLARE
  reader constant regrole := 'aw_inventory_measure';
BEGIN
  IF EXISTS (SELECT FROM pg_shdepend WHERE refclassid = 'pg_authid'::regclass AND refobjid = reader)
    OR EXISTS (SELECT FROM pg_auth_members WHERE reader IN (member, roleid))
    OR EXISTS (SELECT FROM pg_stat_activity WHERE usesysid = reader)
  THEN RAISE EXCEPTION 'Dépendance ou session résiduelle du rôle'; END IF;
END $$;
REASSIGN OWNED BY aw_inventory_measure TO CURRENT_USER;
DROP OWNED BY aw_inventory_measure RESTRICT;
DROP ROLE aw_inventory_measure;
COMMIT;
