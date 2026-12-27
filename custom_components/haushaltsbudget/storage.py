"""Lokaler aktueller Stand. Versionsprüfung verhindert verlorene Änderungen."""

import json
import sqlite3
from contextlib import closing

from .budget import empty_budget, validate


class ConflictError(Exception):
    """Der Stand wurde auf einem anderen Gerät bearbeitet."""


def load(path):
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS budget (
            id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL,
            data TEXT NOT NULL)""")
        db.execute("INSERT OR IGNORE INTO budget VALUES (1,0,?)",
                   (json.dumps(empty_budget()),))
        revision, raw = db.execute("SELECT revision,data FROM budget WHERE id=1").fetchone()
        data = json.loads(raw)
        validate(data)
        return revision, data


def save(path, revision, data):
    validate(data)
    if type(revision) is not int or not 0 <= revision < 2**63 - 1:
        raise ValueError("Ungültige Version.")
    with closing(sqlite3.connect(path)) as db, db:
        result = db.execute(
            "UPDATE budget SET data=?,revision=revision+1 WHERE id=1 AND revision=?",
            (json.dumps(data, ensure_ascii=False), revision),
        )
        if result.rowcount != 1:
            raise ConflictError
    return revision + 1
