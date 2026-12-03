WITH eligible AS (
  SELECT source_listing_id COLLATE "C" AS id, title, brand, model, version, year, mileage_km,
         price_eur::bigint * 100 AS price_amount_minor, old_price_eur::bigint * 100 AS old_price_minor,
         fuel, gearbox, color, category AS body, engine, country_name, country, region, postal_code,
         published_on::text, first_seen, seller_type, seller_site, original_url, detail_url, sponsored, last_seen,
         ARRAY(SELECT photo FROM unnest(photos) AS photo
               WHERE photo ~ '^https://(cloud|img)\.leparking\.fr/[^[:space:]\\]+$' LIMIT 200) AS images
    FROM aw_leparking.catalogue
   WHERE source_id = 'src_leparking_fr' AND source_listing_id ~ '^[A-Z0-9]{8}$'
     AND original_url = 'https://www.leparking.fr/tools/' || source_listing_id || '/0/L/P.html'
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
     AND lower(jsonb_build_object('fuel',fuel,'gearbox',gearbox,'color',color,'body',category)::text)::jsonb
         @> lower(%(required_features)s)::jsonb
     AND translate(lower(concat_ws(' ',title,brand,model,version,year,source_listing_id,fuel,engine,country_name)),
                   'àâäçéèêëîïôöùûü','aaaceeeeiioouuu') LIKE ALL (%(search_patterns)s::text[])
), ranked AS (
  SELECT *, %(sort_sign)s * CASE %(sort_field)s WHEN 'price' THEN price_amount_minor WHEN 'km' THEN mileage_km
          WHEN 'year' THEN year WHEN 'observed' THEN (extract(epoch FROM last_seen)*1000000)::bigint ELSE 0 END AS rank
    FROM eligible WHERE NOT %(hasPhotos)s OR cardinality(images) > 0
)
SELECT * FROM ranked
WHERE %(after_id)s = '' OR rank > %(after_rank)s OR (rank IS NULL AND %(after_rank)s IS NOT NULL)
   OR (rank IS NOT DISTINCT FROM %(after_rank)s AND id > %(after_id)s)
ORDER BY rank NULLS LAST, id LIMIT %(page_size)s
