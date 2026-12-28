"""Relational gespeicherter Haushalt mit atomarer Umstellung und Versionsprüfung."""

import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path

from .budget import empty_budget, validate
from .migration import read_and_backup, remove_backup

_SCHEMA_VERSION = 1
_CATEGORIES = {
    "car": "Auto", "home": "Wohnung", "food": "Familienbedarf",
    "subscription": "Abo", "insurance": "Versicherung", "other": "Sonstiges",
}


class ConflictError(Exception):
    """Der Stand wurde auf einem anderen Gerät bearbeitet."""


def _create_tables(db):
    # Einzelne Statements statt executescript: Die Transaktion muss auch die
    # Tabellenerstellung, die Kontrolle und das Entfernen der Altdaten umfassen.
    db.execute("""CREATE TABLE einstellungen (
        id INTEGER PRIMARY KEY CHECK(id=1),
        revision INTEGER NOT NULL CHECK(revision>=0),
        farben_getauscht INTEGER CHECK(farben_getauscht IN (0,1)),
        aufrunden INTEGER CHECK(aufrunden IN (0,1))
    )""")
    db.execute("""CREATE TABLE personen (
        id INTEGER PRIMARY KEY CHECK(id IN (1,2)),
        name TEXT NOT NULL,
        nettogehalt_cent INTEGER NOT NULL CHECK(nettogehalt_cent BETWEEN 0 AND 999999999)
    )""")
    db.execute("""CREATE TABLE kategorien (
        kuerzel TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL
    )""")
    db.executemany("INSERT INTO kategorien VALUES (?,?)", _CATEGORIES.items())
    db.execute("""CREATE TABLE fixkosten (
        position INTEGER PRIMARY KEY CHECK(position>0),
        bezeichnung TEXT NOT NULL,
        betrag_cent INTEGER NOT NULL CHECK(betrag_cent BETWEEN 0 AND 999999999),
        intervall_monate INTEGER NOT NULL CHECK(intervall_monate IN (1,3,6,12)),
        zahler_id INTEGER NOT NULL REFERENCES personen(id),
        gemeinsam INTEGER NOT NULL CHECK(gemeinsam IN (0,1)),
        kategorie TEXT NOT NULL REFERENCES kategorien(kuerzel)
    )""")
    db.execute("""CREATE TABLE einnahmen (
        position INTEGER PRIMARY KEY CHECK(position>0),
        bezeichnung TEXT NOT NULL,
        betrag_cent INTEGER NOT NULL CHECK(betrag_cent BETWEEN 0 AND 999999999),
        intervall_monate INTEGER NOT NULL CHECK(intervall_monate IN (1,3,6,12)),
        empfaenger_id INTEGER NOT NULL REFERENCES personen(id),
        fuer_quote INTEGER NOT NULL CHECK(fuer_quote IN (0,1))
    )""")


def _read(db):
    settings = db.execute(
        "SELECT revision, farben_getauscht, aufrunden FROM einstellungen WHERE id=1"
    ).fetchone()
    people = db.execute("SELECT id, name, nettogehalt_cent FROM personen ORDER BY id").fetchall()
    if settings is None or [p[0] for p in people] != [1, 2]:
        raise ValueError("Haushaltsdaten sind unvollständig.")
    revision, swapped, rounding = settings
    data = {
        "names": [p[1] for p in people],
        "income": [p[2] for p in people],
        "expenses": [
            dict(name=name, amount=amount, months=months, payer=payer-1,
                 shared=bool(shared), category=category)
            for name, amount, months, payer, shared, category in db.execute(
                """SELECT bezeichnung, betrag_cent, intervall_monate, zahler_id,
                          gemeinsam, kategorie FROM fixkosten ORDER BY position"""
            )
        ],
        "extras": [
            dict(name=name, amount=amount, months=months, recipient=recipient-1,
                 include=bool(include))
            for name, amount, months, recipient, include in db.execute(
                """SELECT bezeichnung, betrag_cent, intervall_monate, empfaenger_id,
                          fuer_quote FROM einnahmen ORDER BY position"""
            )
        ],
    }
    # NULL kennzeichnet eine in älteren Haushalten nicht gesetzte Option.
    if swapped is not None:
        data["swap_colors"] = bool(swapped)
    if rounding is not None:
        data["round_up"] = bool(rounding)
    validate(data)
    return revision, data


def _write_rows(db, data, previous):
    """Positionen erhalten die Reihenfolge und gleichnamige Einträge."""
    db.executemany(
        """INSERT INTO personen (id, name, nettogehalt_cent) VALUES (?,?,?)
           ON CONFLICT(id) DO UPDATE SET name=excluded.name, nettogehalt_cent=excluded.nettogehalt_cent
           WHERE name != excluded.name OR nettogehalt_cent != excluded.nettogehalt_cent""",
        [(i+1, name, data["income"][i]) for i, name in enumerate(data["names"])],
    )

    def changed(key):
        old = previous.get(key, [])
        for i, item in enumerate(data.get(key, [])):
            if i >= len(old) or old[i] != item:
                yield i+1, item

    db.execute("DELETE FROM fixkosten WHERE position > ?", (len(data["expenses"]),))
    db.executemany(
        """INSERT OR REPLACE INTO fixkosten
           (position, bezeichnung, betrag_cent, intervall_monate, zahler_id, gemeinsam, kategorie)
           VALUES (?,?,?,?,?,?,?)""",
        ((pos, x["name"], x["amount"], x["months"], x["payer"]+1, x["shared"], x["category"])
         for pos, x in changed("expenses")),
    )
    db.execute("DELETE FROM einnahmen WHERE position > ?", (len(data.get("extras", [])),))
    db.executemany(
        """INSERT OR REPLACE INTO einnahmen
           (position, bezeichnung, betrag_cent, intervall_monate, empfaenger_id, fuer_quote)
           VALUES (?,?,?,?,?,?)""",
        ((pos, x["name"], x["amount"], x["months"], x["recipient"]+1, x["include"])
         for pos, x in changed("extras")),
    )


def _verify(db, revision, data):
    """Alle Eingaben einschließlich Reihenfolge und Revision prüfen."""
    # Bei älteren Ständen kann die leere Liste der Zusatzeinnahmen fehlen.
    if _read(db) != (revision, {"extras": [], **data}):
        raise ValueError("Die gespeicherten Haushaltsdaten stimmen nicht mit dem Original überein.")


def _initialize(db, path):
    tables = {row[0] for row in db.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*'"
    )}
    if tables == {"budget"}:
        revision, data, backup = read_and_backup(db, path)
    elif not tables and not db.execute("SELECT 1 FROM sqlite_master").fetchone():
        revision, data = 0, empty_budget()
    else:
        raise ValueError("Unbekanntes Datenbankformat. Keine Daten übernommen.")

    _create_tables(db)
    db.execute("INSERT INTO einstellungen VALUES (1,?,?,?)",
               (revision, data.get("swap_colors"), data.get("round_up")))
    _write_rows(db, data, {})
    _verify(db, revision, data)
    if db.execute("PRAGMA foreign_key_check").fetchone():
        raise ValueError("Fehlerhafte Zuordnung in den Haushaltsdaten.")
    if tables:
        db.execute("DROP TABLE budget")
    db.execute(f"PRAGMA user_version = {_SCHEMA_VERSION}")
    return (revision, data, backup) if tables else None


def _confirm_migration(path, revision, data):
    """Den festgeschriebenen Stand unabhängig von der Schreibverbindung lesen."""
    uri = Path(path).resolve().as_uri() + "?mode=ro"
    with closing(sqlite3.connect(uri, uri=True)) as db:
        db.execute("BEGIN")
        if (db.execute("PRAGMA user_version").fetchone()[0] != _SCHEMA_VERSION
                or db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]
                or db.execute("PRAGMA foreign_key_check").fetchone()):
            raise ValueError("Datenbankprüfung nach der Umstellung fehlgeschlagen.")
        _verify(db, revision, data)


@contextmanager
def _transaction(path, *, write=False):
    migration = None
    with closing(sqlite3.connect(path, isolation_level=None)) as db, db:
        db.execute("PRAGMA foreign_keys = ON")
        # Bei einer Migration die Sperre vor dem Lesen des alten Standes holen.
        initialize = db.execute("PRAGMA user_version").fetchone()[0] == 0
        db.execute("BEGIN IMMEDIATE" if write or initialize else "BEGIN")
        version = db.execute("PRAGMA user_version").fetchone()[0]
        if version == 0 and not write:
            migration = _initialize(db, path)
        elif version != _SCHEMA_VERSION:
            raise ValueError("Nicht unterstützte Datenbankversion.")
        elif db.execute("SELECT 1 FROM sqlite_master WHERE name='budget'").fetchone():
            raise ValueError("Alte und neue Budgettabellen gleichzeitig vorhanden.")
        yield db
    # Erst nach erfolgreichem COMMIT und Schließen der Verbindung aufräumen.
    if migration is not None:
        revision, data, backup = migration
        _confirm_migration(path, revision, data)
        remove_backup(backup)


def load(path):
    with _transaction(path) as db:
        return _read(db)


def save(path, revision, data):
    validate(data)
    if type(revision) is not int or not 0 <= revision < 2**63 - 1:
        raise ValueError("Ungültige Version.")
    with _transaction(path, write=True) as db:
        current, previous = _read(db)
        if current != revision:
            raise ConflictError
        db.execute("""UPDATE einstellungen SET revision=?, farben_getauscht=?, aufrunden=?
                      WHERE id=1""", (revision+1, data.get("swap_colors"), data.get("round_up")))
        _write_rows(db, data, previous)
        _verify(db, revision+1, data)
    return revision + 1
