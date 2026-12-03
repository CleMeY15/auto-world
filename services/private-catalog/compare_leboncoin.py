"""Compare complete responses on the same disposable database and grant."""
import json
from pathlib import Path
import sys
import unittest

import catalog_reader

sys.path.insert(0, str(catalog_reader.PROJECTION.parent))
from test_catalog_publication import CatalogPublicationTests


if __name__ == "__main__":
    # Supply the reader extracted from the base commit. Resolve its resources
    # against this checkout (the projection and vocabulary must be unchanged).
    baseline = {"__file__": catalog_reader.__file__}
    exec(compile(Path(sys.argv[1]).read_bytes(), "base_catalog_reader", "exec"), baseline)
    current_read = catalog_reader.read
    comparisons = []

    def compare(path, query):
        baseline["publication_grant"] = catalog_reader.publication_grant
        expected = baseline["read"](path, query)
        actual = current_read(path, query)
        if json.dumps(actual, ensure_ascii=False) != json.dumps(expected, ensure_ascii=False):
            raise AssertionError("Leboncoin response changed")
        comparisons.append(True)
        return actual

    catalog_reader.read = compare
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(CatalogPublicationTests)
    result = unittest.TextTestRunner().run(suite)
    if not result.wasSuccessful() or not comparisons:
        sys.exit(1)
    print(f"{len(comparisons)} identical Leboncoin responses")
