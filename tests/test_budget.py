"""Tests ohne Installation von Home Assistant."""

import asyncio
import json
import shutil
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from copy import deepcopy
from pathlib import Path
import sys
import tempfile
from types import ModuleType, SimpleNamespace
import unittest

# Lokale Module ohne die HA-Initialisierung laden.
pkg = ModuleType("local_budget")
pkg.__path__ = [str(Path(__file__).resolve().parents[1] / "custom_components" / "haushaltsbudget")]
sys.modules[pkg.__name__] = pkg

from local_budget.budget import CATEGORIES, calculate, empty_budget
from local_budget.storage import ConflictError, load, save
from local_budget.backup import (
    BackupInProgress, async_pre_backup, async_post_backup, database_access
)


class BackupTest(unittest.IsolatedAsyncioTestCase):
    async def test_backup_restore(self):
        hass = SimpleNamespace(data={})
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "haushaltsbudget.sqlite3"
            copy = Path(folder) / "restored.sqlite3"
            rev, data = load(path)
            data["expenses"] = [expense(12345, 12)]
            async with database_access(hass):
                pause = asyncio.create_task(async_pre_backup(hass))
                await asyncio.sleep(0)
                self.assertFalse(pause.done())
                save(path, rev, data)
            await pause
            with self.assertRaises(BackupInProgress):
                async with database_access(hass):
                    self.fail("Zugriff während der Sicherung")
            shutil.copyfile(path, copy)
            await async_post_backup(hass)
            async with database_access(hass):
                save(path, rev+1, empty_budget())
            self.assertEqual(load(copy), (1, data))
            self.assertEqual(load(path), (2, empty_budget()))


def expense(amount, months=1, payer=0, shared=True, category="other"):
    return dict(name="Test", payer=payer, amount=amount, months=months,
                shared=shared, category=category)


class BudgetTest(unittest.TestCase):
    def setUp(self):
        self.data = empty_budget()
        self.data["income"] = [300000, 200000]

    def test_intervals(self):
        self.data["expenses"] = [expense(120000, n) for n in (1, 3, 6, 12)]
        self.assertEqual(calculate(self.data)["monthly"], [120000,40000,20000,10000])

    def test_additional_income(self):
        self.data["expenses"] = [expense(120000)]
        benefit = dict(name="Kindergeld", recipient=1, amount=25000, months=1, include=False)
        self.data["extras"] = [benefit]
        r = calculate(self.data)
        self.assertEqual(r["income"],525000)
        self.assertEqual(r["earnings"],[300000,225000])
        self.assertEqual(r["weighted"]["transfer"],48000)
        self.assertEqual(r["weighted"]["free"],[228000,177000])
        self.assertEqual(r["balanced"]["free"], [202500, 202500])
        self.assertEqual(r["balanced"]["transfer"], 22500)
        benefit["include"] = True
        r = calculate(self.data)
        self.assertEqual(r["balanced"]["transfer"], 22500)
        self.assertEqual(r["weighted"]["transfer"],51429)
        self.assertEqual(r["equal"]["transfer"],60000)
        self.assertEqual(r["free"],405000)
        self.data["extras"].append(dict(benefit,recipient=0,amount=60000,months=12))
        self.assertEqual(calculate(self.data)["extra_monthly"],[25000,5000])
        benefit["recipient"] = 2
        with self.assertRaises(ValueError):
            calculate(self.data)

    def test_only_excluded_income(self):
        d = empty_budget()
        d["extras"] = [dict(name="Test", recipient=1, amount=12500, months=1, include=False)]
        r = calculate(d)
        self.assertIsNone(r["weighted"])
        self.assertEqual(r["equal"]["free"], [0,12500])

    def test_round_after_sum(self):
        self.data["expenses"] = [expense(10000, 12)] * 3
        r = calculate(self.data)
        self.assertEqual(r["monthly"], [833]*3)
        self.assertEqual(r["cost"], 2500)

    def test_split(self):
        self.data["expenses"] = [expense(120000, category="home"), expense(30000, payer=1),
            expense(65000, shared=False, category="car"),
            expense(45000, payer=1, shared=False, category="food")]
        r = calculate(self.data)
        self.assertEqual(r["shared"],150000)
        self.assertEqual(r["billed"],[185000,75000])
        self.assertEqual(r["equal"]["transfer"],45000)
        self.assertEqual(r["weighted"]["transfer"],30000)
        self.assertEqual(r["weighted"]["free"],[145000,95000])
        self.assertEqual(r["before"], [115000, 125000])
        self.assertEqual(r["balanced"]["transfer"], 5000)
        self.assertEqual(r["balanced"]["free"], [120000, 120000])
        self.assertEqual((r["car"],r["food"],r["home"]),([65000,0],45000,120000))

    def test_family_and_subscription_totals(self):
        self.data["expenses"] = [
            expense(20000, category="food"),
            expense(7500, payer=1, category="food"),
            expense(12000, months=12, category="subscription"),
            expense(499, payer=1, shared=False, category="subscription"),
        ]
        result = calculate(self.data)
        self.assertEqual(result["food"], 27500)
        self.assertEqual(result["subscription"], 1499)
        self.assertEqual(result["cost"], 28999)
        for item in self.data["expenses"]:
            item["category"] = "other"
        uncategorized = calculate(self.data)
        self.assertEqual(uncategorized["subscription"], 0)
        self.assertEqual(uncategorized["other"], result["cost"])
        for key in ("cost", "equal", "weighted", "free"):
            self.assertEqual(result[key], uncategorized[key])

    def test_insurance_reassignment(self):
        self.data["expenses"] = [
            expense(120000, months=12, shared=False, category="car"),
            expense(4500, months=3, payer=1, category="insurance"),
        ]
        before = calculate(self.data)
        self.assertEqual(before["insurance"], 1500)
        self.data["expenses"][0]["category"] = "insurance"
        after = calculate(self.data)
        self.assertEqual(after["insurance"], 11500)
        self.assertEqual(after["car"], [0, 0])
        for key in ("cost", "equal", "weighted", "balanced", "free"):
            self.assertEqual(before[key], after[key])

    def test_categories_show_each_payer_before_transfers(self):
        keys = ("car", "home", "food", "subscription", "insurance", "provision", "other")
        self.assertEqual(calculate(empty_budget())["by_category"], {k: [0, 0] for k in keys})
        for i, key in enumerate(keys, 1):
            self.data["expenses"].extend([
                expense(1200*i, months=12, category=key),
                expense(50, shared=False, category=key),
                expense(600*i, months=3, payer=1, category=key),
            ])
        result = calculate(self.data)
        for i, key in enumerate(keys, 1):
            self.assertEqual(result["by_category"][key], [100*i+50, 200*i])
        self.assertEqual(result["billed"], [3150, 5600])

    def test_category_columns_reconcile_fractional_months(self):
        for n in range(1, 25):
            self.data["expenses"] = [
                expense(10000+n, months=12, category="home"),
                expense(4001, months=3, category="insurance"),
                expense(9999+n, months=6, payer=1, category="food"),
                expense(11001, months=12, payer=1, category="home"),
            ]
            result = calculate(self.data)
            rows = result["by_category"]
            self.assertEqual(rows["insurance"][1], 0)
            self.assertEqual(rows["food"][0], 0)
            self.assertEqual(rows["car"], [0, 0])
            totals = [sum(pair[i] for pair in rows.values()) for i in range(2)]
            self.assertEqual(totals, result["billed"])
            self.assertEqual(sum(totals), result["cost"])

    def test_reverse(self):
        self.data["expenses"] = [expense(70000), expense(80000, payer=1)]
        self.assertEqual(calculate(self.data)["weighted"]["transfer"],-20000)

    def test_equal_remainder_can_reverse_direction(self):
        self.data["expenses"] = [expense(60000)]
        r = calculate(self.data)
        self.assertEqual(r["equal"]["transfer"], 30000)
        self.assertEqual(r["weighted"]["transfer"], 24000)
        self.assertEqual(r["balanced"]["transfer"], -20000)
        self.assertEqual(r["balanced"]["free"], [220000, 220000])

    def test_balance_without_shared_bills(self):
        self.data["expenses"] = [expense(100000, shared=False)]
        self.assertEqual(calculate(self.data)["balanced"]["transfer"], 0)
        self.data["expenses"] = []
        self.assertEqual(calculate(self.data)["balanced"]["transfer"], -50000)

    def test_balance_odd_cents_and_deficit(self):
        for income, due, remaining in [
            ([10001, 0], -5000, [5001, 5000]),
            ([0, 10001], 5000, [5000, 5001]),
            ([2, 1], 0, [2, 1]),
        ]:
            r = calculate(dict(self.data, income=income))
            self.assertEqual(r["balanced"]["free"], remaining)
            self.assertEqual(r["balanced"]["transfer"], due)
        r = calculate(dict(empty_budget(), expenses=[expense(301, shared=False)]))
        self.assertEqual(r["balanced"]["free"], [-151, -150])
        self.assertEqual(r["balanced"]["transfer"], 150)

    def test_zero_and_overdrawn(self):
        d = empty_budget()
        d["expenses"] = [expense(100)]
        r = calculate(d)
        self.assertIsNone(r["weighted"])
        self.assertEqual(r["equal"]["free"],[-50,-50])
        d["income"][1] = 100
        self.assertEqual(calculate(d)["weighted"]["transfer"], 100)

    def test_totals(self):
        for i in range(1,100):
            self.data["expenses"] = [expense(i,12),expense(777,3,1),expense(i,6,1,False)]
            r = calculate(self.data)
            self.assertLessEqual(abs(r["balanced"]["free"][0]-r["balanced"]["free"][1]), 1)
            for mode in ("equal","weighted","balanced"):
                self.assertEqual(sum(r[mode]["cost"]),r["cost"])
                self.assertEqual(sum(r[mode]["free"]),r["free"])
                self.assertEqual(r["before"][0] + r[mode]["transfer"], r[mode]["free"][0])
                self.assertEqual(r["before"][1] - r[mode]["transfer"], r[mode]["free"][1])

    def test_storage(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"test.db"
            rev, original = load(path)
            self.assertEqual(original, empty_budget())
            self.data["expenses"] = [expense(1200,12)]
            self.assertEqual(save(path,rev,self.data),1)
            with self.assertRaises(ConflictError):
                save(path,rev,original)
            with self.assertRaises(ValueError):
                save(path,1,dict(self.data,expenses=[expense(1,0)]))
            self.assertEqual(load(path),(1,self.data))
            self.assertEqual(save(path,1,original),2)
            self.assertEqual(load(path),(2,original))

    def test_colors_do_not_change_budget(self):
        self.data["expenses"] = [expense(12345)]
        swapped = dict(self.data, swap_colors=True)
        self.assertEqual(calculate(swapped), calculate(self.data))
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"test.db"
            rev, original = load(path)
            self.assertNotIn("swap_colors", original)
            save(path, rev, swapped)
            self.assertEqual(load(path)[1], swapped)
        with self.assertRaises(ValueError):
            calculate(dict(self.data, swap_colors="false"))

    def test_rounding_is_a_saved_display_preference(self):
        self.data["expenses"] = [expense(12001, 12), expense(499)]
        rounded = dict(self.data, round_up=True, swap_colors=True)
        self.assertEqual(calculate(rounded), calculate(self.data))
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"test.db"
            rev, _ = load(path)
            save(path, rev, self.data)
            self.assertNotIn("round_up", load(path)[1])
            save(path, 1, rounded)
            rev, restored = load(path)
            self.assertEqual(restored, rounded)
            del restored["round_up"]
            save(path, rev, restored)
            self.assertEqual(load(path)[1], dict(self.data, swap_colors=True))
        for invalid in (1, "false", None):
            with self.assertRaises(ValueError):
                calculate(dict(self.data, round_up=invalid))

    def test_validation(self):
        for item in [expense(1,5), expense(-1), expense(True), expense(1,payer=2), expense(1.0)]:
            with self.assertRaises(ValueError):
                calculate(dict(self.data,expenses=[item]))


class RelationalStorageTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "haushaltsbudget.sqlite3"
        self.data = {
            "names": ["Jörg", "Zoë"], "income": [322145, 172301],
            "expenses": [
                expense(10001+i, (1, 3, 6, 12)[i % 4], i % 2, i % 3 != 0, category)
                for i, category in enumerate(CATEGORIES)
            ],
            "extras": [
                dict(name="Zuschuss", amount=25123, months=1, recipient=1, include=False),
                dict(name="Zuschuss", amount=50101, months=12, recipient=0, include=True),
            ],
            "round_up": True, "swap_colors": True,
        }
        self.data["expenses"].append(self.data["expenses"][1].copy())

    def create_household(self):
        rev, _ = load(self.path)
        return save(self.path, rev, self.data)

    def test_relational_storage_and_later_edits(self):
        self.create_household()
        rev, data = load(self.path)
        self.assertEqual((rev, data), (1, self.data))
        self.assertEqual(calculate(data), calculate(self.data))
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("PRAGMA user_version").fetchone(), (1,))
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone(), ("ok",))
            tables = db.execute("SELECT name FROM sqlite_master WHERE type='table'")
            self.assertEqual({name for name, in tables}, {
                "personen", "einstellungen", "kategorien", "fixkosten", "einnahmen"
            })
            self.assertEqual(db.execute("""
                SELECT p.name, f.betrag_cent, f.intervall_monate, k.name
                FROM fixkosten f JOIN personen p ON p.id=f.zahler_id
                JOIN kategorien k ON k.kuerzel=f.kategorie WHERE f.position=2
            """).fetchone(), ("Zoë", 10002, 3, "Wohnung"))
        del data["expenses"][0]
        data["expenses"][1]["amount"] = 999999999
        data["extras"].reverse()
        data["extras"][0]["include"] = False
        data["income"][1] = 0
        data["names"][1] = "Sam"
        del data["round_up"]
        self.assertEqual(save(self.path, rev, data), 2)
        with self.assertRaises(ConflictError):
            save(self.path, 1, self.data)
        self.assertEqual(load(self.path), (2, data))
        self.assertEqual(list(self.path.parent.glob("*.sqlite3")), [self.path])

    def test_add_provision_to_existing_household(self):
        self.data["expenses"] = [
            row for row in self.data["expenses"] if row["category"] != "provision"
        ]
        rev = self.create_household()
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("DELETE FROM kategorien WHERE kuerzel='provision'")
        self.assertEqual(load(self.path), (rev, self.data))
        self.data["expenses"].append(expense(120000, months=12, payer=1, category="provision"))
        save(self.path, rev, self.data)
        new_rev, data = load(self.path)
        self.assertEqual((new_rev, data), (rev + 1, self.data))
        self.assertEqual(calculate(data)["by_category"]["provision"], [0, 10000])
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute(
                "SELECT name FROM kategorien WHERE kuerzel='provision'"
            ).fetchone(), ("Vorsorge",))

    def test_unsupported_format_stays_untouched(self):
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("CREATE TABLE budget (id INTEGER PRIMARY KEY, revision INTEGER, data TEXT)")
            db.execute("INSERT INTO budget VALUES (1, 42, ?)", (json.dumps(self.data),))
        original = self.path.read_bytes()
        with self.assertRaises(ValueError):
            load(self.path)
        with self.assertRaises(ValueError):
            save(self.path, 42, empty_budget())
        self.assertEqual(self.path.read_bytes(), original)
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])

    def test_mixed_versions_preserve_both_tables(self):
        self.create_household()
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("CREATE TABLE budget (revision INTEGER)")
            db.execute("INSERT INTO budget VALUES (0)")
        with self.assertRaises(ValueError):
            load(self.path)
        with self.assertRaises(ValueError):
            save(self.path, 1, empty_budget())
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("SELECT revision FROM einstellungen").fetchone(), (1,))
            self.assertEqual(db.execute("SELECT revision FROM budget").fetchone(), (0,))

    def test_unknown_database_version_is_not_reset(self):
        self.create_household()
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("PRAGMA user_version=99")
        original = self.path.read_bytes()
        with self.assertRaises(ValueError):
            load(self.path)
        self.assertEqual(self.path.read_bytes(), original)

    def test_concurrent_first_open(self):
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(load, [self.path, self.path]))
        self.assertEqual(results, [(0, empty_budget())] * 2)
        self.assertEqual(list(self.path.parent.glob("*.sqlite3")), [self.path])

    def test_failed_edit_rolls_back_all_tables(self):
        self.create_household()
        changed = deepcopy(self.data)
        changed["names"][0] = "Alex"
        changed["expenses"].clear()
        changed["extras"][1]["amount"] = 1
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("""CREATE TRIGGER fail_write BEFORE INSERT ON einnahmen
                BEGIN SELECT RAISE(ABORT, 'Schreibfehler'); END""")
        with self.assertRaises(sqlite3.IntegrityError):
            save(self.path, 1, changed)
        self.assertEqual(load(self.path), (1, self.data))


if __name__ == "__main__":
    if "--calculate" in sys.argv:
        print(json.dumps(calculate(json.load(sys.stdin))))
    else:
        unittest.main()
