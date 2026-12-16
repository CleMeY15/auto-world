\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog;
DO $$
BEGIN
  IF current_database() <> 'autoworld' THEN
    RAISE EXCEPTION 'Base autoworld requise';
  END IF;
END $$;

SELECT EXISTS (SELECT FROM pg_roles WHERE rolname='aw_inventory_measure') AS installed \gset
\if :installed
\else
  \echo Rôle déjà retiré
  COMMIT;
  \quit
\endif

REVOKE SELECT (source_listing_id, eligible, last_seen, price_eur, brand_key, model_key, fuel_key, country_code, year, mileage_km, region, postal_code, engine, country, images, seller_site, first_seen, published_on) ON aw_leparking.catalog_current FROM aw_inventory_measure;
REVOKE SELECT (source_id, source_listing_id, last_seen, price_eur, currency, photos, anomalies) ON aw_leparking.catalogue FROM aw_inventory_measure;
REVOKE SELECT (collected, displayed, current_rows, choices_rows) ON aw_leparking.catalog_refresh_metrics FROM aw_inventory_measure;
REVOKE SELECT (source_id, source_listing_id, page_id, sweep_cycle, withdrawn_at) ON aw_leparking.listing FROM aw_inventory_measure;
REVOKE SELECT (id, status, finished_at) ON aw_leparking.sweep FROM aw_inventory_measure;
REVOKE SELECT (id, observed_at) ON aw_leparking.page FROM aw_inventory_measure;
REVOKE SELECT (source_listing_id, page_id, source_id, price_eur, currency) ON aw_leparking.observation FROM aw_inventory_measure;
REVOKE SELECT (month, expected, brand_id, countries) ON aw_leparking.brand_plan FROM aw_inventory_measure;
REVOKE SELECT (month, expected, brand_id, country_id) ON aw_leparking.country_plan FROM aw_inventory_measure;
REVOKE SELECT (status, capped, month) ON aw_leparking.segment FROM aw_inventory_measure;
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
