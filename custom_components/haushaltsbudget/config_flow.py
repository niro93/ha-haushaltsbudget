"""Einrichtung und Freigabe des lokalen Haushalts."""

from collections import Counter

try:
    import probatio as vol
except ImportError:  # Home Assistant mit Voluptuous
    import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import selector

from . import DOMAIN
from .access import EDITORS, READERS, shareable


class BudgetFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Einrichtung ohne persönliche Daten im Konfigurationseintrag."""

    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return BudgetOptionsFlow()

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        if user_input is not None:
            return self.async_create_entry(title="Haushaltsbudget", data={})
        return self.async_show_form(step_id="user")


class BudgetOptionsFlow(config_entries.OptionsFlowWithReload):
    """Freigaben werden ausschließlich über die HA-Integrationsoptionen verwaltet."""

    async def async_step_init(self, user_input=None):
        users = [user for user in await self.hass.auth.async_get_users() if shareable(user)]
        if not users and not any(self.config_entry.options.get(k) for k in (READERS, EDITORS)):
            return self.async_abort(reason="no_users")

        names = Counter((user.name or "").casefold() for user in users)
        choices = []
        for user in sorted(users, key=lambda u: (u.name or "").casefold()):
            label = user.name or user.id
            if user.name and names[user.name.casefold()] > 1:
                label = f"{user.name} ({user.id[:8]})"
            choices.append({"value": user.id, "label": label})

        ids = {user.id for user in users}
        errors = {}
        if user_input is not None:
            readers = user_input.get(READERS, [])
            editors = user_input.get(EDITORS, [])
            if not (set(readers) | set(editors)) <= ids:
                errors["base"] = "unknown_user"
            elif set(readers).intersection(editors):
                errors["base"] = "duplicate_user"
            else:
                return self.async_create_entry(
                    title="", data={READERS: readers, EDITORS: editors}
                )

        values = self.config_entry.options if user_input is None else user_input
        fields = {}
        for key in (READERS, EDITORS):
            selected = [uid for uid in values.get(key, []) if uid in ids]
            fields[vol.Optional(key, description={"suggested_value": selected})] = (
                selector.SelectSelector(selector.SelectSelectorConfig(
                    options=choices, multiple=True, mode=selector.SelectSelectorMode.DROPDOWN
                ))
            )
        return self.async_show_form(step_id="init", data_schema=vol.Schema(fields), errors=errors)
