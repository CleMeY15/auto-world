WITH eligible AS (
  SELECT source_listing_id COLLATE "C" AS id, title, brand, model, version, year, mileage_km,
         price_eur::bigint * 100 AS price_amount_minor, old_price_eur::bigint * 100 AS old_price_minor,
         fuel, gearbox, color, category AS body, engine, country_name, coalesce(country_code, country) AS country, region, postal_code,
         published_on::text, first_seen, seller_type, seller_site, original_url, detail_url, sponsored, last_seen,
         photos, price_eur
    FROM aw_leparking.catalogue
   WHERE source_id = 'src_leparking_fr' AND source_listing_id ~ '^[A-Z0-9]{8}$'
     AND original_url IN ('https://www.leparking.fr/tools/' || source_listing_id || '/0/L/P.html',
                          'https://www.leparking.fr/tools/' || source_listing_id || '/0/D/P.html',
                          'https://www.leparking.fr/tools/' || source_listing_id || '/0/T/P.html')
     AND now() < %(valid_until)s::timestamptz AND last_seen BETWEEN %(valid_from)s::timestamptz AND now()
     AND last_seen >= now() - %(seconds)s * interval '1 second'
     AND (%(listing_id)s = '' OR source_listing_id = %(listing_id)s)
     AND (%(brand)s = '' OR lower(brand) = lower(%(brand)s))
     AND (%(model)s = '' OR lower(model) = lower(%(model)s))
     AND (%(priceMin)s IS NULL OR price_eur >= %(priceMin)s)
     AND (%(priceMax)s IS NULL OR price_eur <= %(priceMax)s)
     AND (%(kmMin)s IS NULL OR mileage_km >= %(kmMin)s)
     AND (%(kmMax)s IS NULL OR mileage_km <= %(kmMax)s)
     AND (%(yearMin)s IS NULL OR year >= %(yearMin)s)
     AND (%(yearMax)s IS NULL OR year <= %(yearMax)s)
     AND (NOT %(hasPrice)s OR price_eur IS NOT NULL)
     AND %(seatsMin)s IS NULL AND %(seatsMax)s IS NULL
     {features}
     AND (cardinality(%(search_patterns)s::text[]) = 0 OR
          lower(regexp_replace(normalize(replace(concat_ws(' ',title,brand,model,version,year,source_listing_id,fuel,engine,country_name),'‐','-'), NFKD),
                               U&'[\0300-\036F]', '', 'g') COLLATE "C") LIKE ALL (%(search_patterns)s::text[]))
), page AS MATERIALIZED (
  SELECT * FROM eligible
   WHERE ({cursor}) AND (NOT %(hasPhotos)s OR EXISTS (
     SELECT FROM unnest(photos) AS photo WHERE {photo}))
   {order} LIMIT %(page_size)s
)
{projection}
