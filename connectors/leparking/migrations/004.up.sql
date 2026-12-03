BEGIN;
CREATE INDEX IF NOT EXISTS catalog_listing_recent ON aw_leparking.listing (last_seen, source_listing_id COLLATE "C");
CREATE INDEX IF NOT EXISTS catalog_listing_catalog_id ON aw_leparking.listing (source_id, source_listing_id COLLATE "C", page_id);
CREATE INDEX IF NOT EXISTS catalog_observation_listing ON aw_leparking.observation (source_id, source_listing_id, page_id);
CREATE INDEX IF NOT EXISTS catalog_observation_catalog_id ON aw_leparking.observation (source_id, source_listing_id COLLATE "C", page_id);
CREATE INDEX IF NOT EXISTS catalog_price_asc ON aw_leparking.observation (source_id, price_eur ASC NULLS LAST, source_listing_id COLLATE "C");
CREATE INDEX IF NOT EXISTS catalog_price_desc ON aw_leparking.observation (source_id, price_eur DESC NULLS LAST, source_listing_id COLLATE "C");
CREATE INDEX IF NOT EXISTS catalog_km_asc ON aw_leparking.observation (source_id, mileage_km ASC NULLS LAST, source_listing_id COLLATE "C");
CREATE INDEX IF NOT EXISTS catalog_km_desc ON aw_leparking.observation (source_id, mileage_km DESC NULLS LAST, source_listing_id COLLATE "C");
CREATE INDEX IF NOT EXISTS catalog_year_asc ON aw_leparking.observation (source_id, year ASC NULLS LAST, source_listing_id COLLATE "C");
CREATE INDEX IF NOT EXISTS catalog_year_desc ON aw_leparking.observation (source_id, year DESC NULLS LAST, source_listing_id COLLATE "C");
CREATE INDEX IF NOT EXISTS catalog_observed_asc ON aw_leparking.listing (source_id, last_seen ASC NULLS LAST, source_listing_id COLLATE "C");
CREATE INDEX IF NOT EXISTS catalog_observed_desc ON aw_leparking.listing (source_id, last_seen DESC NULLS LAST, source_listing_id COLLATE "C");
CREATE INDEX IF NOT EXISTS catalog_brand_price ON aw_leparking.observation
  (lower(brand), price_eur ASC NULLS LAST, source_listing_id COLLATE "C")
  WHERE original_url IN ('https://www.leparking.fr/tools/' || source_listing_id || '/0/L/P.html',
                          'https://www.leparking.fr/tools/' || source_listing_id || '/0/D/P.html',
                          'https://www.leparking.fr/tools/' || source_listing_id || '/0/T/P.html');
CREATE INDEX IF NOT EXISTS catalog_brand_price_desc ON aw_leparking.observation
  (lower(brand), price_eur DESC NULLS LAST, source_listing_id COLLATE "C")
  WHERE original_url IN ('https://www.leparking.fr/tools/' || source_listing_id || '/0/L/P.html',
                          'https://www.leparking.fr/tools/' || source_listing_id || '/0/D/P.html',
                          'https://www.leparking.fr/tools/' || source_listing_id || '/0/T/P.html');
COMMIT;
