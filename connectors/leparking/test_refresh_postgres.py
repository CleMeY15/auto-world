"""Integration with the disposable cluster bootstrapped by test-postgres.sh."""

import json
import os
import subprocess
import sys
import time
import unittest
from configparser import ConfigParser
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

import psycopg2

import storage
from parser import Listing


class ReleaseContract(unittest.TestCase):
    def test_service_hardening(self):
        unit = ConfigParser(interpolation=None, strict=False)
        unit.read(
            Path(__file__).parent / "systemd/aw-leparking-catalog-refresh.service"
        )
        service = unit["Service"]
        for setting in (
            "NoNewPrivileges",
            "RestrictNamespaces",
            "MemoryDenyWriteExecute",
            "RestrictRealtime",
            "RestrictSUIDSGID",
            "LockPersonality",
        ):
            self.assertEqual(service[setting], "yes")
        self.assertEqual(service["UMask"], "0077")
        self.assertEqual(service["SystemCallErrorNumber"], "EPERM")
        self.assertEqual(service["KeyringMode"], "private")
        path = Path(__file__).parent / "systemd/aw-leparking-catalog-refresh.service"
        self.assertEqual(
            [
                s
                for s in path.read_text().splitlines()
                if s.startswith("SystemCallFilter=")
            ],
            [
                "SystemCallFilter=@system-service",
                "SystemCallFilter=~@privileged @resources",
            ],
        )
        self.assertEqual(
            service["RestrictAddressFamilies"].split(),
            ["AF_UNIX", "AF_INET", "AF_INET6"],
        )
        self.assertEqual(service["SystemCallArchitectures"], "native")

    def test_release_instructions(self):
        guide = (
            Path(__file__).resolve().parents[2]
            / "docs/operations/PRIVATE_CATALOG_RELEASE.md"
        ).read_text()
        self.assertIn(
            "CREATE ROLE aw_leparking_refresher LOGIN CONNECTION LIMIT 2;", guide
        )
        self.assertIn("systemctl --user stop aw-leparking-catalog-refresh.timer", guide)
        self.assertIn(
            "coalesce(max(last_seen) >= now() - interval '30 days', false)", guide
        )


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
                return (
                    json.loads(result.stdout.splitlines()[-1]) if result.stdout else {}
                )

            cur.execute("SET ROLE aw_leparking_refresher")
            for query in (
                "SELECT * FROM aw_leparking.listing",
                "UPDATE aw_leparking.listing SET last_seen=now()",
                "SELECT * FROM aw_leparking.catalog_current",
            ):
                with self.assertRaises(psycopg2.errors.InsufficientPrivilege):
                    cur.execute(query)
            cur.execute("RESET ROLE")
            empty = run(4)
            self.assertEqual(
                (empty["status"], empty["collected"]), ("collection_stale", None)
            )
            run(2, "--max-lag-hours", "-1")
            run(2, "--max-collection-age-hours", "nan")
            cur.execute("""
                SET search_path = aw_leparking;
                INSERT INTO run VALUES (gen_random_uuid(), now(), 'test');
                INSERT INTO page SELECT gen_random_uuid(), id, repeat('0',64),
                    'test','test','GET',200,now(),0 FROM run;
                INSERT INTO observation (page_id,source_id,source_listing_id,url,title)
                    SELECT id,'src_leparking_fr','00000001','test','test' FROM page;
                INSERT INTO listing SELECT source_id,source_listing_id,page_id,
                    now()-interval '9 hours',now()-interval '9 hours' FROM observation;
            """)
            cur.execute(
                "SELECT pg_stat_reset_single_table_counters(oid) FROM pg_class "
                "WHERE oid IN ('catalog_current'::regclass, 'catalog_choices'::regclass)"
            )
            first_run = run(0)
            self.assertEqual(first_run["current_rows"], 1)
            self.assertIn("vacuum", first_run["durations_seconds"])
            cur.execute(
                "SELECT count(*) FROM pg_stat_all_tables WHERE analyze_count > 0 "
                "AND vacuum_count > 0 "
                "AND relid IN ('catalog_current'::regclass, 'catalog_choices'::regclass)"
            )
            self.assertEqual(cur.fetchone()[0], 2)
            cur.execute(
                "SELECT relallvisible = relpages FROM pg_class "
                "WHERE oid = 'catalog_current'::regclass"
            )
            self.assertTrue(cur.fetchone()[0])
            self.assertEqual(run(0)["lag_seconds"], 0)

            self.assertGreater(
                run(4, "--max-collection-age-hours", "8")["collection_age_seconds"],
                28800,
            )
            cur.execute("SELECT id FROM run")
            run_id = cur.fetchone()[0]
            cur.execute("SELECT last_seen + interval '9 hours' FROM listing")
            observed_at = cur.fetchone()[0]
            # Pause the first process after current has taken its snapshot.
            with admin:
                cur.execute("REFRESH MATERIALIZED VIEW CONCURRENTLY catalog_choices")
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
                        with (
                            closing(psycopg2.connect(admin.dsn)) as writer,
                            writer.cursor() as wc,
                        ):
                            wc.execute("SET search_path=aw_leparking")
                            wc.execute("SET lock_timeout='1s'")
                            wc.execute("SELECT pg_try_advisory_xact_lock(211,1)")
                            self.assertTrue(wc.fetchone()[0])
                            storage.save(
                                writer,
                                {
                                    "id": str(uuid4()),
                                    "run_id": run_id,
                                    "sha256": "1" * 64,
                                    "url": "test",
                                    "request_url": "test",
                                    "method": "GET",
                                    "http_status": 200,
                                    "observed_at": observed_at,
                                },
                                [
                                    Listing(
                                        "00000001",
                                        "test",
                                        "test",
                                        None,
                                        None,
                                        None,
                                        None,
                                        None,
                                        None,
                                        None,
                                    )
                                ],
                                0,
                            )
                        busy = run(3)
                        self.assertEqual(
                            (busy["refresh_status"], busy["lag_seconds"]),
                            ("skipped_busy", 32400),
                        )
                        self.assertEqual(
                            run(0, "--max-lag-hours", "10")["status"], "skipped_busy"
                        )
                        admin.commit()
                        output, _ = first.communicate(timeout=10)
                        self.assertEqual(first.returncode, 3, output)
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
            self.assertEqual(run(0)["status"], "error")
            cur.execute("UPDATE listing SET last_seen=last_seen + interval '9 hours'")
            failed = run(3)
            self.assertEqual(
                (failed["refresh_status"], failed["stage"], failed["lag_seconds"]),
                ("error", "catalog_choices", 32400),
            )
            cur.execute("GRANT MAINTAIN ON catalog_choices TO aw_leparking_refresher")
            cur.execute("REFRESH MATERIALIZED VIEW catalog_current WITH NO DATA")
            unavailable = run(5)
            self.assertEqual(
                (unavailable["status"], unavailable["stage"]),
                ("metrics_error", "catalog_current"),
            )
            cur.execute("REFRESH MATERIALIZED VIEW catalog_current")
            self.assertEqual(run(0)["status"], "ok")
