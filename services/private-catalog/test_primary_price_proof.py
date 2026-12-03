from datetime import datetime, timedelta, timezone
from unittest import TestCase
from unittest.mock import Mock

import catalog_reader as catalog


class PrimaryPriceProofTests(TestCase):
    def test_rust_export_without_structured_evidence(self):
        at = datetime.now(timezone.utc)
        deadline = at + timedelta(minutes=5)
        # Listing 44 was written while the Rust evidence trigger was disabled.
        # Its projection retains a price, but its history view yields NULL cents.
        primary = {"source_listing_id": "44", "record_at": at, "record_time_kind": "file_export",
                   "price_amount_minor": 55500}
        cursor = Mock()
        cursor.fetchall.return_value = [{"record_at": at, "kind": "file_export", "cents": None,
                                        "deadline": deadline, "primary_deadline": deadline}]
        with self.assertRaisesRegex(catalog.CatalogUnavailable, "history_primary_unconfirmed"):
            catalog.read_history(cursor, {}, primary)
        primary["price_amount_minor"] = None
        self.assertIsNone(catalog.read_history(cursor, {}, primary)["records"][0]["cents"])
