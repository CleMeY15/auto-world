"""Integration with the disposable cluster bootstrapped by test-postgres.sh."""

import json
import os
import subprocess
import sys
import time
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

import psycopg2


@unittest.skipUnless(os.environ.get("AW0211_TEST_SOCKET"), "run test-postgres.sh")
class Refresh(unittest.TestCase):
    def test_refresh(self):
        socket = os.environ["AW0211_TEST_SOCKET"]
        with (
            TemporaryDirectory() as tmp,
            closing(
                psycopg2.connect(
                    host=socket, user="postgres", dbname="aw0211_disposable"
                )
            ) as admin,
            admin.cursor() as cur,
        ):
            admin.autocommit = True
            services = Path(tmp) / "pg_service.conf"
            roles = ["aw_leparking_refresher", "aw_leparking_reader"]
            services.write_text(
                "".join(
                    f"[{role}]\nhost={socket}\nuser={role}\ndbname=aw0211_disposable\n"
                    for role in roles
                )
            )
            env = dict(os.environ, PGSERVICEFILE=str(services))
            cmd = [sys.executable, "refresh_catalog.py"]

            def run(expected, *args):
                result = subprocess.run(
                    [*cmd, *args],
                    check=False,
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=15,
                )
                self.assertEqual(
                    result.returncode, expected, result.stdout + result.stderr
                )
                return json.loads(result.stdout.splitlines()[-1])

            cur.execute("SET ROLE aw_leparking_refresher")
            for query in (
                "SELECT * FROM aw_leparking.listing",
                "UPDATE aw_leparking.listing SET last_seen=now()",
                "SELECT * FROM aw_leparking.catalog_current",
            ):
                with self.assertRaises(psycopg2.errors.InsufficientPrivilege):
                    cur.execute(query)
            cur.execute("RESET ROLE")
            self.assertEqual(run(0)["current_rows"], 0)
            cur.execute("""
                SET search_path = aw_leparking;
                INSERT INTO run VALUES (gen_random_uuid(), now(), 'test');
                INSERT INTO page SELECT gen_random_uuid(), id, repeat('0',64),
                    'test','test','GET',200,now(),0 FROM run;
                INSERT INTO observation (page_id,source_id,source_listing_id,url,title)
                    SELECT id,'src_leparking_fr','00000001','test','test' FROM page;
                INSERT INTO listing SELECT source_id,source_listing_id,page_id,
                    '2020-01-01','2020-01-01' FROM observation;
            """)
            self.assertEqual(run(0)["current_rows"], 1)
            self.assertEqual(run(0)["lag_seconds"], 0)

            # Pause the first process after current has taken its snapshot.
            with admin:
                cur.execute("REFRESH MATERIALIZED VIEW catalog_choices")
                with subprocess.Popen(
                    cmd, env=env, stdout=subprocess.PIPE, text=True
                ) as first:
                    try:
                        for _ in range(100):
                            cur.execute(
                                "SELECT EXISTS (SELECT FROM pg_locks WHERE "
                                "relation='catalog_choices'::regclass AND NOT granted)"
                            )
                            if cur.fetchone()[0]:
                                break
                            time.sleep(0.03)
                        else:
                            self.fail("first refresh never reached choices")
                        self.assertEqual(run(0)["status"], "skipped_busy")
                        cur.execute(
                            "UPDATE listing SET last_seen=last_seen + interval '9 hours'"
                        )
                        admin.commit()
                        output, _ = first.communicate(timeout=10)
                        self.assertEqual(first.returncode, 2, output)
                        report = json.loads(output.splitlines()[-1])
                        self.assertEqual(
                            (report["status"], report["lag_seconds"]), ("stale", 32400)
                        )
                    finally:
                        first.kill()
            self.assertEqual(run(0)["status"], "ok")
            cur.execute(
                "REVOKE MAINTAIN ON catalog_choices FROM aw_leparking_refresher"
            )
            self.assertEqual(run(2)["stage"], "catalog_choices")
