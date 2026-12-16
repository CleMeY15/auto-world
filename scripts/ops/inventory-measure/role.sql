\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog;
DO $$
BEGIN
  IF current_database() <> 'autoworld' THEN
    RAISE EXCEPTION 'Base autoworld requise';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'aw_inventory_measure') THEN
    CREATE ROLE aw_inventory_measure LOGIN NOINHERIT NOSUPERUSER NOCREATEDB
      NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 1;
  ELSIF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'aw_inventory_measure'
      AND rolcanlogin AND NOT (rolinherit OR rolsuper OR rolcreatedb OR rolcreaterole
        OR rolreplication OR rolbypassrls) AND rolconnlimit = 1) THEN
    RAISE EXCEPTION 'Attributs inattendus du rôle existant';
  END IF;
END $$;

ALTER ROLE aw_inventory_measure VALID UNTIL :'valid_until';
ALTER ROLE aw_inventory_measure SET default_transaction_read_only = on;
ALTER ROLE aw_inventory_measure SET statement_timeout = '15s';
ALTER ROLE aw_inventory_measure SET lock_timeout = '1s';
ALTER ROLE aw_inventory_measure SET idle_in_transaction_session_timeout = '15s';
GRANT CONNECT ON DATABASE autoworld TO aw_inventory_measure;
GRANT USAGE ON SCHEMA aw_leparking TO aw_inventory_measure;
-- One allowlist for the grants and the effective privilege audit.
CREATE TEMP TABLE inventory_columns (relation regclass PRIMARY KEY, columns text[] NOT NULL) ON COMMIT DROP;
INSERT INTO pg_temp.inventory_columns VALUES
  ('aw_leparking.catalog_current', '{source_listing_id,eligible,last_seen,price_eur,brand_key,model_key,fuel_key,country_code,year,mileage_km,region,postal_code,engine,country,images,seller_site,first_seen,published_on}'),
  ('aw_leparking.catalogue', '{source_id,source_listing_id,last_seen,price_eur,currency,photos,anomalies}'),
  ('aw_leparking.catalog_refresh_metrics', '{collected,displayed,current_rows,choices_rows}'),
  ('aw_leparking.listing', '{source_id,source_listing_id,page_id,sweep_cycle,withdrawn_at}'),
  ('aw_leparking.sweep', '{id,status,finished_at}'),
  ('aw_leparking.page', '{id,observed_at}'),
  ('aw_leparking.observation', '{source_listing_id,page_id,source_id,price_eur,currency}'),
  ('aw_leparking.brand_plan', '{month,expected,brand_id,countries}'),
  ('aw_leparking.country_plan', '{month,expected,brand_id,country_id}'),
  ('aw_leparking.segment', '{status,capped,month}');

DO $$
DECLARE
  reader constant regrole := 'aw_inventory_measure';
  db oid := (SELECT oid FROM pg_database WHERE datname = current_database());
  entry record;
BEGIN
  FOR entry IN SELECT relation, array_to_string(columns, ', ') AS names FROM pg_temp.inventory_columns LOOP
    EXECUTE format('GRANT SELECT (%s) ON %s TO aw_inventory_measure', entry.names, entry.relation);
  END LOOP;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE oid = reader AND isfinite(rolvaliduntil)
    AND rolvaliduntil > now() AND rolvaliduntil <= now() + interval '24 hours')
  THEN RAISE EXCEPTION 'Expiration attendue dans les prochaines 24 heures'; END IF;
  IF EXISTS (SELECT FROM pg_auth_members WHERE reader IN (roleid, member))
    OR EXISTS (SELECT FROM pg_db_role_setting WHERE setrole = reader AND
      (setdatabase <> 0 OR cardinality(setconfig) <> 4))
  THEN RAISE EXCEPTION 'Appartenance ou configuration inattendue'; END IF;

  -- Inclut les propriétaires, ACL explicites, objets partagés et autres bases.
  IF EXISTS (SELECT FROM pg_shdepend WHERE refclassid = 'pg_authid'::regclass
    AND refobjid = reader AND NOT (deptype = 'a' AND (
      (classid = 'pg_database'::regclass AND objid = db AND dbid = 0) OR
      (dbid = db AND classid = 'pg_namespace'::regclass AND objid = 'aw_leparking'::regnamespace) OR
      (dbid = db AND classid = 'pg_class'::regclass AND objid IN (SELECT relation FROM pg_temp.inventory_columns)))))
  THEN RAISE EXCEPTION 'Propriété ou droit explicite hors périmètre'; END IF;

  -- Les droits PUBLIC sont additifs. Refuser les défauts incompatibles.
  IF has_database_privilege(reader, db, 'CREATE,TEMP,CONNECT WITH GRANT OPTION')
    OR EXISTS (SELECT FROM pg_database WHERE datallowconn AND oid <> db
      AND has_database_privilege(reader, oid, 'CONNECT'))
  THEN RAISE EXCEPTION 'Droits de base inattendus (CONNECT, CREATE ou TEMP)'; END IF;

  IF EXISTS (SELECT FROM pg_namespace WHERE nspname !~ '^pg_' AND nspname <> 'information_schema'
    AND (has_schema_privilege(reader, oid, 'CREATE,USAGE WITH GRANT OPTION') OR
      (nspname NOT IN ('aw_leparking','public') AND has_schema_privilege(reader, oid, 'USAGE'))))
  THEN RAISE EXCEPTION 'Droit de schéma inattendu'; END IF;

  IF EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'
      AND c.relkind IN ('r','p','v','m','f','S') AND (
      has_table_privilege(reader, c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN,SELECT WITH GRANT OPTION')
      OR has_any_column_privilege(reader, c.oid, 'INSERT,UPDATE,REFERENCES,SELECT WITH GRANT OPTION')
      OR has_table_privilege(reader, c.oid, 'SELECT')
      OR EXISTS (SELECT FROM pg_attribute a LEFT JOIN pg_temp.inventory_columns allowed
        ON allowed.relation = c.oid WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
        AND has_column_privilege(reader, c.oid, a.attnum, 'SELECT')
          <> coalesce(a.attname::text = ANY(allowed.columns), false))
      OR (c.relkind = 'S' AND has_sequence_privilege(reader, c.oid, 'USAGE,SELECT,UPDATE'))))
    OR EXISTS (SELECT FROM information_schema.role_table_grants
      WHERE grantee = 'aw_inventory_measure' AND (privilege_type <> 'SELECT' OR is_grantable = 'YES'))
  THEN RAISE EXCEPTION 'Droit de relation inattendu'; END IF;

  IF EXISTS (SELECT FROM pg_proc WHERE prosecdef AND has_schema_privilege(reader, pronamespace, 'USAGE')
    AND has_function_privilege(reader, oid, 'EXECUTE') AND pronamespace <> 'pg_catalog'::regnamespace)
  THEN RAISE EXCEPTION 'Routine SECURITY DEFINER accessible'; END IF;
END $$;
COMMIT;
