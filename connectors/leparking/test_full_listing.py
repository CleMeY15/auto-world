import json
import unittest

import cli
import segments
from parser import parse
from test_connector import URL, card, page


def vehicle_card(vehicle):
    body = card().replace(
        '<i class="flag-fr"></i>',
        """
      <div class="location"><span class="sprite de"></span><span class="upper">ALLEMAGNE</span></div>
      <p class="old-prix"><s>7 500</s></p><p class="btn-publication">17/06/2022</p>""",
    )
    return page(
        '<li class="holder-9876543210 li-result">'
        + body
        + '<div class="site-bottom"><p class="link-mysite"><a href="/tools/DEMO0001/0/L/P.html">demo.invalid</a></p></div></li>'
        + '<script type="application/ld+json">'
        + vehicle
        + "</script>"
    )


class FullListing(unittest.TestCase):
    def test_vehicle_conflicts_and_untrusted_urls(self):
        v = {
            "@type": "Vehicle",
            "offers": {
                "priceCurrency": "EUR",
                "price": 3,
                "availableAtOrFrom": {
                    "address": {"addressCountry": {"name": "FRANCE"}}
                },
            },
            "productionDate": "2012",
            "mileageFromOdometer": {"unitCode": "KM", "value": 2},
            "image": [
                "https://cloud.leparking.fr/p.jpg",
                "https://cloud.leparking.fr.evil.invalid/a",
                "javascript:void(0)",
            ],
            "description": "line\nCatégorie FICTIVE",
        }
        row = parse(
            vehicle_card(json.dumps(v, ensure_ascii=False).replace("\\n", "\n")), URL
        )[0][0]
        self.assertEqual(
            (
                row.price_eur,
                row.year,
                row.mileage_km,
                row.country_code,
                row.country_name,
                row.anomalies,
            ),
            (6800, 2020, 10000, "DE", "ALLEMAGNE", 4),
        )
        self.assertEqual(
            (row.internal_id, row.category, row.old_price_eur, str(row.published_on)),
            (9876543210, "FICTIVE", 7500, "2022-06-17"),
        )
        self.assertEqual(row.photos, ["https://cloud.leparking.fr/p.jpg"])
        self.assertEqual(row.seller_site, "demo.invalid")
        self.assertTrue(row.original_url.endswith("/tools/DEMO0001/0/L/P.html"))
        self.assertIsNone(row.seller_type)
        fallback = parse(vehicle_card("{"), URL)[0][0]
        self.assertEqual((fallback.anomalies, fallback.price_eur), (1, 6800))

    def test_seed_and_page_bounds(self):
        with self.assertRaises(ValueError):
            cli.seed_url(URL + "?page=2")
        body = page(
            card()
            + '<div class="pagin"><b class="pagin_selected">999999</b></div><a rel="next" href="?page=1000000">suite</a>'
        )
        self.assertEqual(parse(body, URL + "?page=999999")[2], "unsupported_pagination")

    def test_year_boundaries_and_cap(self):
        self.assertEqual(
            list(
                segments.partitions(
                    2019, 2022, 2, lambda lo, hi: 2 * (hi - lo + 1) + (lo == 2022)
                )
            ),
            [
                (2019, 2019, 2, False),
                (2020, 2020, 2, False),
                (2021, 2021, 2, False),
                (2022, 2022, 3, True),
            ],
        )
