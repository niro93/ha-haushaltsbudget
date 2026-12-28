"""Rechteprüfung mit echten Budgetdaten in einer temporären Testdatenbank."""

import importlib.util
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch


if importlib.util.find_spec("homeassistant") is None:
    # Ohne HA nur die Registrierung und das Formular-Framework ersetzen.
    class ConfigFlow:
        def __init_subclass__(cls, **kwargs):
            super().__init_subclass__()

    def identity(value):
        return value

    modules = {
        "homeassistant": SimpleNamespace(config_entries=SimpleNamespace(
            ConfigFlow=ConfigFlow, OptionsFlowWithReload=object)),
        "homeassistant.core": SimpleNamespace(callback=identity),
        "homeassistant.components": SimpleNamespace(
            frontend=Mock(), panel_custom=Mock(), websocket_api=SimpleNamespace(
                websocket_command=lambda schema: identity, async_response=identity)),
        "homeassistant.components.http": SimpleNamespace(StaticPathConfig=Mock()),
        "homeassistant.exceptions": SimpleNamespace(ConfigEntryNotReady=Exception),
        "homeassistant.helpers": SimpleNamespace(config_validation=Mock(), selector=Mock()),
        "probatio": SimpleNamespace(Optional=lambda key, **kw: key, Schema=identity),
    }
    with patch.dict(sys.modules, modules):
        from custom_components import haushaltsbudget as budget
        from custom_components.haushaltsbudget import config_flow
else:
    from custom_components import haushaltsbudget as budget
    from custom_components.haushaltsbudget import config_flow


def account(uid, *, admin=False, active=True, system=False):
    return SimpleNamespace(id=uid, name="Test", is_admin=admin, is_active=active,
                           system_generated=system)


class AccessTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "haushaltsbudget.sqlite3"
        self.entry = SimpleNamespace(options={})
        self.hass = SimpleNamespace(
            data={}, config=SimpleNamespace(path=lambda name: str(self.path)),
            async_add_executor_job=AsyncMock(side_effect=lambda fn,*args: fn(*args)),
        )
        self.hass.data[budget.DOMAIN] = (self.path, self.entry)
        self.rev, self.data = budget.storage.load(self.path)
        self.data["income"] = [12345, 65432]

    async def request(self, user, write=False):
        connection = SimpleNamespace(user=user, send_result=Mock(), send_error=Mock())
        msg = {"id": 13}
        if write:
            msg.update(data=self.data, revision=self.rev)
        await budget._respond(self.hass, connection, msg, write=write)
        return connection

    def denied(self, connection):
        connection.send_result.assert_not_called()
        self.assertEqual(connection.send_error.call_args.args[:2], (13, "unauthorized"))

    async def test_admin_only_by_default(self):
        for user in (None, account("visitor"), account("inactive", active=False),
                     account("bot", system=True)):
            self.denied(await self.request(user))
            self.denied(await self.request(user, write=True))
        self.hass.async_add_executor_job.assert_not_awaited()
        admin = account("admin", admin=True)
        self.assertTrue((await self.request(admin)).send_result.call_args.args[1]["can_edit"])
        (await self.request(admin, write=True)).send_result.assert_called_once()
        self.assertEqual(budget.storage.load(self.path), (1, self.data))

    async def test_reader_cannot_change_anything(self):
        self.entry.options = {"readers":["viewer"], "editors":["editor"]}
        reader = account("viewer")
        result = (await self.request(reader)).send_result.call_args.args[1]
        self.assertFalse(result["can_edit"])
        self.assertNotIn("editors", result)
        self.hass.async_add_executor_job.reset_mock()
        self.denied(await self.request(reader, write=True))
        self.denied(await self.request(account("same-name")))
        self.denied(await self.request(account("editor", active=False), write=True))
        self.denied(await self.request(account("editor", system=True)))
        self.hass.async_add_executor_job.assert_not_awaited()
        self.assertEqual(budget.storage.load(self.path)[1]["income"], [0,0])
        self.entry.options = {}
        self.denied(await self.request(reader))

    async def test_editor_and_downgrade(self):
        user = account("editor")
        self.entry.options = {"editors":[user.id]}
        result = (await self.request(user, write=True)).send_result.call_args.args[1]
        self.assertTrue(result["can_edit"])
        self.assertEqual(budget.storage.load(self.path), (1, self.data))
        self.entry.options = {"readers":[user.id]}
        self.denied(await self.request(user, write=True))
        self.assertFalse((await self.request(user)).send_result.call_args.args[1]["can_edit"])

    async def test_access_revoked_while_reading(self):
        self.entry.options = {"readers":["viewer"]}

        def revoke(fn, *args):
            self.entry.options = {}
            return fn(*args)

        self.hass.async_add_executor_job.side_effect = revoke
        self.denied(await self.request(account("viewer")))

    async def test_sidebar_registration(self):
        for options, admin_only in (({}, True), ({"readers":["viewer"]}, False),
                                    ({"editors":["editor"]}, False)):
            self.entry.options = options
            with patch.object(budget.panel_custom, "async_register_panel", new_callable=AsyncMock) as register:
                await budget.async_setup_entry(self.hass, self.entry)
                self.assertIs(register.call_args.kwargs["require_admin"], admin_only)

    async def test_options(self):
        self.hass.auth = SimpleNamespace(async_get_users=AsyncMock(return_value=[
            account("viewer"), account("editor"), account("admin", admin=True),
            account("inactive", active=False), account("bot", system=True),
        ]))
        flow = SimpleNamespace(hass=self.hass, config_entry=self.entry,
                               async_create_entry=lambda **kw: kw, async_show_form=lambda **kw: kw,
                               async_abort=lambda **kw: kw)
        step = config_flow.BudgetOptionsFlow.async_step_init
        self.assertIn("data_schema", await step(flow))
        options = {"readers":["viewer"], "editors":["editor"]}
        self.assertEqual((await step(flow, options))["data"], options)
        self.entry.options = options
        self.assertEqual((await step(flow, {}))["data"], {"readers":[], "editors":[]})
        overlap = dict(options, editors=["viewer"])
        self.assertEqual((await step(flow, overlap))["errors"]["base"], "duplicate_user")
        for uid in ("inactive", "admin", "bot", "deleted"):
            result = await step(flow, {"editors":[uid]})
            self.assertEqual(result["errors"]["base"], "unknown_user")
        self.hass.auth.async_get_users.return_value = [account("admin", admin=True)]
        self.entry.options = {}
        self.assertEqual((await step(flow))["reason"], "no_users")
