"""Lokales Haushaltsbudget für zwei Personen."""

import sqlite3
from pathlib import Path

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers import config_validation as cv

from . import storage
from .access import EDITORS, READERS, access_level
from .backup import BackupInProgress, database_access
from .budget import calculate

DOMAIN = "haushaltsbudget"
URL = "/haushaltsbudget_static/panel.js"
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass, config):
    """Einmalige Registrierung, auch bei erneutem Laden des Eintrags."""
    await hass.http.async_register_static_paths([
        StaticPathConfig(URL, str(Path(__file__).with_name("panel.js")), False)
    ])
    websocket_api.async_register_command(hass, get_budget)
    websocket_api.async_register_command(hass, save_budget)
    return True


async def async_setup_entry(hass, entry):
    path = hass.config.path("haushaltsbudget.sqlite3")
    try:
        async with database_access(hass):
            await hass.async_add_executor_job(storage.load, path)
    except (sqlite3.Error, ValueError, OSError, BackupInProgress) as exc:
        raise ConfigEntryNotReady(
            "Haushaltsbudget kann nicht geöffnet werden. Bitte die Datenbank, "
            "Schreibrechte und freien Speicher im Konfigurationsordner prüfen."
        ) from exc
    await panel_custom.async_register_panel(
        hass, frontend_url_path=DOMAIN, webcomponent_name="haushaltsbudget-panel",
        sidebar_title="Haushaltsbudget", sidebar_icon="mdi:wallet-outline",
        module_url=f"{URL}?v=1.2.1", embed_iframe=False,
        require_admin=not (entry.options.get(READERS) or entry.options.get(EDITORS)),
    )
    hass.data[DOMAIN] = (path, entry)
    return True


async def async_unload_entry(hass, entry):
    hass.data.pop(DOMAIN, None)
    frontend.async_remove_panel(hass, DOMAIN)
    return True


@websocket_api.websocket_command({"type": f"{DOMAIN}/get"})
@websocket_api.async_response
async def get_budget(hass, connection, msg):
    await _respond(hass, connection, msg, write=False)


@websocket_api.websocket_command({"type": f"{DOMAIN}/save", "revision": int, "data": dict})
@websocket_api.async_response
async def save_budget(hass, connection, msg):
    await _respond(hass, connection, msg, write=True)


async def _respond(hass, connection, msg, *, write):
    try:
        async with database_access(hass):
            current = hass.data.get(DOMAIN)
            if current is None:
                connection.send_error(msg["id"], "unavailable", "Haushaltsbudget ist nicht aktiv.")
                return
            path, entry = current
            level = access_level(connection.user, entry.options)
            if level is None:
                connection.send_error(msg["id"], "unauthorized",
                                      "Für dein Konto ist das Haushaltsbudget nicht freigegeben.")
                return
            if write and level != EDITORS:
                connection.send_error(msg["id"], "unauthorized",
                                      "Du hast nur Leserechte. Bitte neu laden.")
                return
            if write:
                data = msg.get("data")
                revision = await hass.async_add_executor_job(
                    storage.save, path, msg.get("revision"), data
                )
            else:
                revision, data = await hass.async_add_executor_job(storage.load, path)
            # Während des Datenbankzugriffs kann die Freigabe entzogen worden sein.
            if (hass.data.get(DOMAIN) is not current
                    or access_level(connection.user, entry.options) != level):
                connection.send_error(msg["id"], "unauthorized",
                                      "Zugriff geändert. Bitte neu laden.")
                return
        result = calculate(data)
    except BackupInProgress:
        connection.send_error(msg["id"], "backup_busy",
                              "Sicherung läuft. Bitte nach der Sicherung erneut versuchen.")
    except storage.ConflictError:
        connection.send_error(msg["id"], "conflict",
                              "Die Daten wurden geändert. Bitte neu laden und erneut bearbeiten.")
    except (ValueError, sqlite3.Error, OSError) as exc:
        message = (str(exc) if write and isinstance(exc, ValueError)
                   else "Datenbankfehler. Bitte die lokale Datei prüfen.")
        connection.send_error(msg["id"], "budget_error", message)
    else:
        connection.send_result(msg["id"], {
            "revision": revision, "data": data, "result": result, "can_edit": level == EDITORS,
        })
