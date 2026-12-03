BEGIN;
SET LOCAL search_path=aw_leparking,pg_catalog;
ALTER TABLE segment ADD COLUMN IF NOT EXISTS model_id text,
                    ADD COLUMN IF NOT EXISTS model text,
                    ADD COLUMN IF NOT EXISTS model_sum int,
                    ADD COLUMN IF NOT EXISTS split_expected int;
ALTER TABLE segment DROP CONSTRAINT IF EXISTS segment_month_brand_id_country_id_year_min_year_max_key;
CREATE UNIQUE INDEX IF NOT EXISTS segment_model_identity
 ON segment(month,brand_id,country_id,year_min,year_max,model_id) NULLS NOT DISTINCT;
CREATE TABLE IF NOT EXISTS brand_plan (
 month date NOT NULL, brand text NOT NULL, brand_id text NOT NULL, expected int NOT NULL,
 countries jsonb NOT NULL, year_min int NOT NULL, year_max int NOT NULL,
 PRIMARY KEY(month,brand), UNIQUE(month,brand_id)
);
CREATE TABLE IF NOT EXISTS country_plan (
 month date NOT NULL, brand_id text NOT NULL, country_id text NOT NULL,
 expected int NOT NULL, probes int NOT NULL, PRIMARY KEY(month,brand_id,country_id)
);
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='aw_leparking_writer') THEN
   GRANT SELECT, INSERT ON brand_plan,country_plan TO aw_leparking_writer;
   GRANT UPDATE(model_sum,split_expected) ON segment TO aw_leparking_writer;
 END IF;
END $$;
COMMIT;
