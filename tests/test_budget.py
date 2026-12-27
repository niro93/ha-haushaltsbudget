"""Tests ohne Installation von Home Assistant."""

import asyncio
import json
import shutil
from pathlib import Path
import sys
import tempfile
from types import ModuleType, SimpleNamespace
import unittest

# Nur die zwei unabhängigen Module laden, ohne die HA-Initialisierung.
pkg = ModuleType("local_budget")
pkg.__path__ = [str(Path(__file__).resolve().parents[1] / "custom_components" / "haushaltsbudget")]
sys.modules[pkg.__name__] = pkg

from local_budget.budget import calculate, empty_budget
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
        benefit["include"] = True
        r = calculate(self.data)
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
        for key in ("cost", "equal", "weighted", "free"):
            self.assertEqual(result[key], uncategorized[key])

    def test_reverse(self):
        self.data["expenses"] = [expense(70000), expense(80000, payer=1)]
        self.assertEqual(calculate(self.data)["weighted"]["transfer"],-20000)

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
            for mode in ("equal","weighted"):
                self.assertEqual(sum(r[mode]["cost"]),r["cost"])
                self.assertEqual(sum(r[mode]["free"]),r["free"])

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

    def test_validation(self):
        for item in [expense(1,5), expense(-1), expense(True), expense(1,payer=2), expense(1.0)]:
            with self.assertRaises(ValueError):
                calculate(dict(self.data,expenses=[item]))


if __name__ == "__main__":
    if "--calculate" in sys.argv:
        print(json.dumps(calculate(json.load(sys.stdin))))
    else:
        unittest.main()
