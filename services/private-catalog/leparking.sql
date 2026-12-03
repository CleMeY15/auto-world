WITH eligible AS (
  SELECT source_listing_id COLLATE "C" AS id, title, brand, model, version, year, mileage_km,
         price_eur::bigint * 100 AS price_amount_minor, old_price_eur::bigint * 100 AS old_price_minor,
         fuel, gearbox, color, category AS body, engine, country_name, coalesce(country_code, country) AS country, region, postal_code,
         published_on::text, first_seen, seller_type, seller_site, original_url, detail_url, sponsored, last_seen,
         images, has_photos, price_eur
    FROM aw_leparking.catalog_current
   WHERE eligible
     AND now() < %(valid_until)s::timestamptz AND last_seen BETWEEN %(valid_from)s::timestamptz AND now()
     AND last_seen >= now() - %(seconds)s * interval '1 second'
     AND (%(listing_id)s = '' OR source_listing_id = %(listing_id)s)
     AND (%(brand)s = '' OR brand_key = %(brand)s)
     AND (%(model)s = '' OR model_key = %(model)s)
     AND (%(priceMin)s IS NULL OR price_eur >= %(priceMin)s)
     AND (%(priceMax)s IS NULL OR price_eur <= %(priceMax)s)
     AND (%(kmMin)s IS NULL OR mileage_km >= %(kmMin)s)
     AND (%(kmMax)s IS NULL OR mileage_km <= %(kmMax)s)
     AND (%(yearMin)s IS NULL OR year >= %(yearMin)s)
     AND (%(yearMax)s IS NULL OR year <= %(yearMax)s)
     AND (NOT %(hasPrice)s OR price_eur IS NOT NULL)
     AND %(seatsMin)s IS NULL AND %(seatsMax)s IS NULL
     {features}
     {search}
), page AS MATERIALIZED (
  SELECT {page_columns} FROM eligible
   WHERE ({cursor}) AND (NOT %(hasPhotos)s OR has_photos)
   {order} LIMIT %(page_size)s
)
{projection}
