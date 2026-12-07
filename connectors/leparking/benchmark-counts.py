"""Emit the real reader's three count statements, with synthetic constants, for psql."""

import sys
from pathlib import Path

from psycopg2.extensions import adapt

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / "services/private-catalog")
)
import catalog_reader as catalog

grant = {"valid_from": "2000-01-01", "valid_until": "2100-01-01", "seconds": 8 * 86400}
print(r"\timing on")
for label, criteria in (
    ("general", {}),
    ("prix", {"priceMin": "59999", "priceMax": "59999"}),
    ("couleur absente", {"color": "Rare"}),
):
    print(r"\echo", label)
    filters = catalog.filter_params(criteria, catalog.PARKING_ID)
    statement, values = catalog.parking_statement(
        "", 10001, "", filters, grant, counting=True
    )
    print(
        statement % {k: adapt(v).getquoted().decode("utf-8") for k, v in values.items()}
        + ";"
    )
