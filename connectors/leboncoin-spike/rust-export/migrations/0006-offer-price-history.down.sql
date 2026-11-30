BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '5s';
SELECT pg_advisory_xact_lock(109624, 137100);
DO $$ BEGIN
    IF current_database() <> 'autoworld'
       OR obj_description('aw_acquisition_trial.catalog_dom_price_history'::regclass, 'pg_class') IS DISTINCT FROM 'autofind-offer-price-history/v1'
       OR obj_description('aw_acquisition_trial.catalog_rust_price_history'::regclass, 'pg_class') IS DISTINCT FROM 'autofind-offer-price-history/v1'
    THEN RAISE EXCEPTION 'wrong_project_catalogue'; END IF;
END $$;
DROP VIEW aw_acquisition_trial.catalog_dom_price_history, aw_acquisition_trial.catalog_rust_price_history;
COMMIT;
