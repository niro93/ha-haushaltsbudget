"""Sicherung und Prüfung des bisherigen JSON-Formats bis Version 1.0.0."""

import json
import logging
import os
import sqlite3
from contextlib import closing
from itertools import count
from pathlib import Path

from .budget import validate

_LOGGER = logging.getLogger(__name__)


def _legacy_row(db):
    columns = [row[1] for row in db.execute("PRAGMA table_info(budget)")]
    if columns != ["id", "revision", "data"]:
        raise ValueError("Unbekanntes Format der bisherigen Budgettabelle.")
    rows = db.execute("SELECT id, revision, data FROM budget").fetchall()
    if len(rows) != 1 or rows[0][0] != 1:
        raise ValueError("Die alte Datenbank enthält keinen eindeutigen Haushalt.")
    _, revision, raw = rows[0]
    if type(revision) is not int or revision < 0 or not isinstance(raw, str):
        raise ValueError("Ungültiger Stand der bisherigen Budgettabelle.")
    return revision, raw


def _matches_backup(path, original):
    """Auch nach einem abgebrochenen Update eine intakte Sicherung wiederverwenden."""
    uri = path.resolve().as_uri() + "?mode=ro"
    with closing(sqlite3.connect(uri, uri=True)) as db:
        return (db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
                and _legacy_row(db) == original)


def _backup(path, original):
    # Keine vorhandene Sicherung überschreiben, auch nicht nach einem Restore.
    for number in count():
        suffix = f"-{number}" if number else ""
        target = path.with_name(f"{path.stem}.vor-1.1.0{suffix}.sqlite3")
        try:
            fd = os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        except FileExistsError:
            if target.is_file() and not target.is_symlink():
                try:
                    if _matches_backup(target, original):
                        # Eine bereits vorhandene Datei nie automatisch löschen.
                        return None
                except (sqlite3.Error, ValueError):
                    pass
            continue
        os.close(fd)
        break

    # Die aufrufende Verbindung hält die Schreibsperre. Für die SQLite-Sicherung
    # eine zweite Leseverbindung verwenden, damit auch WAL-Daten erfasst werden.
    with closing(sqlite3.connect(path)) as source, closing(sqlite3.connect(target)) as dest:
        source.backup(dest)
    if not _matches_backup(target, original):
        raise ValueError("Sicherung vor der Datenbankumstellung konnte nicht geprüft werden.")
    return target, target.stat()


def remove_backup(backup):
    """Nur die unveränderte, in diesem Durchlauf erstellte Kopie entfernen."""
    if backup is None:
        return
    path, original = backup
    try:
        current = path.lstat()
        if (os.path.samestat(original, current) and original.st_size == current.st_size
                and original.st_mtime_ns == current.st_mtime_ns):
            path.unlink()
        else:
            _LOGGER.warning("Geänderte Migrationssicherung bleibt erhalten: %s", path.name)
    except OSError as exc:
        _LOGGER.warning("Migrationssicherung konnte nicht entfernt werden: %s", exc)


def read_and_backup(db, path):
    """Erst nach erfolgreicher Prüfung darf die Umstellung beginnen."""
    revision, raw = _legacy_row(db)
    data = json.loads(raw)
    validate(data)
    backup = _backup(Path(path), (revision, raw))
    return revision, data, backup
