BEGIN;
SET LOCAL search_path=aw_leparking,pg_catalog;
DROP TABLE IF EXISTS country_plan,brand_plan;
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_attribute WHERE attrelid='segment'::regclass
            AND attname='model_id' AND NOT attisdropped) THEN
   DELETE FROM segment WHERE model_id IS NOT NULL;
   DROP INDEX segment_model_identity;
   ALTER TABLE segment DROP COLUMN model_id, DROP COLUMN model,
     DROP COLUMN model_sum, DROP COLUMN split_expected,
     ADD UNIQUE NULLS NOT DISTINCT(month,brand_id,country_id,year_min,year_max);
 END IF;
END $$;
COMMIT;
