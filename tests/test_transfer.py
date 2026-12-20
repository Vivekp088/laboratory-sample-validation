import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from sample_register.transfer import transfer
from sample_register.register import connect, history


def record(name):
    return {"action":"add","at":1735689600000,"data":{"id":name,"material":"Label card",
            "collected":"2024-01-01","received":"2024-01-02","actor":"Reviewer"}}


class Transfer(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dest = Path(tmp.name)/"practice.sqlite"
        self.pack = {"app":"samples","version":1,"events":[record("S2")]}

    def test_hold(self):
        self.pack["events"].append({"action":"move","at":1735689601000,
            "data":{"id":"S2","stage":"hold","actor":"Operator","note":"Reference missing"}})
        self.assertFalse(transfer(self.pack)["committed"])
        self.assertEqual(transfer(self.pack,self.dest)["samples"], {"S2":"hold"})
        with closing(connect(self.dest)) as db:
            self.assertEqual(history(db,"S2")[-1]["stamp"],"2025-01-01T00:00:01+00:00")

    def test_conflict_rolls_back_batch(self):
        transfer(self.pack,self.dest)
        self.pack["events"].insert(0,record("S1"))
        with self.assertRaises(sqlite3.IntegrityError):
            transfer(self.pack,self.dest)
        with closing(connect(self.dest)) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM samples").fetchone()[0],1)

    def test_bad_dates(self):
        self.pack["events"][0]["data"]["received"]="2023-01-02"
        with self.assertRaisesRegex(ValueError,"Event 1"):
            transfer(self.pack,self.dest)
        self.assertFalse(self.dest.exists())

    def test_foreign_workspace(self):
        self.pack["app"]="desk"
        with self.assertRaises(ValueError):
            transfer(self.pack)
