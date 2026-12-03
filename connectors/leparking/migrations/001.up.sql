BEGIN;
CREATE SCHEMA aw_leparking;
SET LOCAL search_path = aw_leparking;
CREATE TABLE run (id uuid PRIMARY KEY, started_at timestamptz NOT NULL, status text NOT NULL);
CREATE TABLE page (
 id uuid PRIMARY KEY, run_id uuid NOT NULL REFERENCES run, sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
 url text NOT NULL, request_url text NOT NULL, method text NOT NULL CHECK(method IN ('GET','POST')), http_status int NOT NULL, observed_at timestamptz NOT NULL, rejected int NOT NULL DEFAULT 0
);
CREATE TABLE observation (
 page_id uuid NOT NULL REFERENCES page, source_id text NOT NULL CHECK(source_id='src_leparking_fr'),
 source_listing_id text NOT NULL CHECK(source_listing_id ~ '^[A-Z0-9]{8}$'),
 url text NOT NULL, title text NOT NULL, price_eur int CHECK(price_eur>0), year int, mileage_km int,
 fuel text, gearbox text, postal_code text, country text, PRIMARY KEY(page_id,source_id,source_listing_id)
);
CREATE TABLE listing (
 source_id text NOT NULL, source_listing_id text NOT NULL, page_id uuid NOT NULL,
 first_seen timestamptz NOT NULL, last_seen timestamptz NOT NULL CHECK(last_seen>=first_seen),
 PRIMARY KEY(source_id,source_listing_id),
 FOREIGN KEY(page_id,source_id,source_listing_id) REFERENCES observation
);
CREATE TABLE monthly_quota (
 month date NOT NULL, source_listing_id text NOT NULL, PRIMARY KEY(month,source_listing_id)
);
CREATE VIEW catalogue AS SELECT o.*, l.first_seen, l.last_seen FROM listing l JOIN observation o USING(page_id,source_id,source_listing_id);
COMMIT;
