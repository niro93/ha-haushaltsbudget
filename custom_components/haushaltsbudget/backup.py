"""Während der HA-Sicherung dürfen sich die SQLite-Dateien nicht ändern."""

from asyncio import Lock
from contextlib import asynccontextmanager

_LOCK = "haushaltsbudget_io_lock"
_PAUSED = "haushaltsbudget_backup"


@asynccontextmanager
async def database_access(hass):
    async with hass.data.setdefault(_LOCK, Lock()):
        if hass.data.get(_PAUSED):
            raise BackupInProgress
        yield


class BackupInProgress(Exception):
    """Der Haushalt wird gerade gesichert."""


async def async_pre_backup(hass):
    """Erst laufende Transaktionen abschließen, dann die Sicherung zulassen."""
    async with hass.data.setdefault(_LOCK, Lock()):
        hass.data[_PAUSED] = True


async def async_post_backup(hass):
    hass.data.pop(_PAUSED, None)
