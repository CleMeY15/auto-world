BEGIN;
DROP VIEW aw_leparking.catalogue;
DROP TABLE aw_leparking.monthly_quota, aw_leparking.listing, aw_leparking.observation, aw_leparking.page, aw_leparking.run;
DROP SCHEMA aw_leparking;
COMMIT;
