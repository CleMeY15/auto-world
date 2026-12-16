\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '10s';
DROP VIEW aw_leparking.price_history;
COMMIT;
