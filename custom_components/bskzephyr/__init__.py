"""The BSK Zephyr integration."""

from __future__ import annotations
from dataclasses import dataclass
from pathlib import Path

from .const import DOMAIN
from .coordinator import BSKDataUpdateCoordinator, async_setup_device_coordinator
from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import CONF_PASSWORD, CONF_USERNAME, Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from bskzephyr import BSKZephyrClient, InvalidAuthError
from homeassistant.exceptions import ConfigEntryAuthFailed

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

CARD_URL = f"/{DOMAIN}/bskzephyr-card.js"
CARD_PATH = Path(__file__).parent / "frontend" / "bskzephyr-card.js"

_PLATFORMS: list[Platform] = [
    Platform.NUMBER,
    Platform.SELECT,
    Platform.SENSOR,
    Platform.SWITCH,
]


@dataclass(kw_only=True)
class BSKZephyrData:
    coordinator: BSKDataUpdateCoordinator


type BSKZephyrConfigEntry = ConfigEntry[BSKZephyrData]  # noqa: F821


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Serve the dashboard card and load it on every dashboard."""
    integration = await async_get_integration(hass, DOMAIN)
    await hass.http.async_register_static_paths(
        [StaticPathConfig(CARD_URL, str(CARD_PATH), cache_headers=False)]
    )
    # The version query makes browsers fetch the card again after an update.
    add_extra_js_url(hass, f"{CARD_URL}?v={integration.version}")
    return True


async def async_setup_entry(hass: HomeAssistant, entry: BSKZephyrConfigEntry) -> bool:
    """Set up BSK Zephyr from a config entry."""

    client = BSKZephyrClient(
        async_get_clientsession(hass),
        entry.data[CONF_USERNAME],
        entry.data[CONF_PASSWORD],
    )

    try:
        await client.login()
    except InvalidAuthError as err:
        raise ConfigEntryAuthFailed("Credentials error from BSK Zephyr") from err

    coordinator = await hass.async_create_task(
        async_setup_device_coordinator(hass, entry, client)
    )
    entry.runtime_data = BSKZephyrData(coordinator=coordinator)

    await hass.config_entries.async_forward_entry_setups(entry, _PLATFORMS)

    return True


async def async_unload_entry(hass: HomeAssistant, entry: BSKZephyrConfigEntry) -> bool:
    """Unload a config entry."""
    return await hass.config_entries.async_unload_platforms(entry, _PLATFORMS)
