"""DataUpdateCoordinator for BSK Zephyr."""

from __future__ import annotations

from datetime import timedelta
import logging

from aiohttp import ClientError

from homeassistant.const import CONF_USERNAME
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from bskzephyr import BSKZephyrClient, InvalidAuthError, Zephyr, ZephyrException

from .const import DOMAIN, SUPPORTED_MODELS

_LOGGER = logging.getLogger(__name__)


class BSKDataUpdateCoordinator(DataUpdateCoordinator[list[Zephyr]]):
    """BSK Zephyr Data Update Coordinator."""

    def __init__(
        self,
        hass: HomeAssistant,
        config_entry,
        client: BSKZephyrClient,
    ) -> None:
        """Initialize data coordinator."""
        super().__init__(
            hass,
            _LOGGER,
            config_entry=config_entry,
            name=f"{DOMAIN}_{config_entry.data[CONF_USERNAME]}",
            update_interval=timedelta(minutes=2),
            always_update=False,
        )

        self.data = {}
        self.api = client

    async def _async_update_data(self) -> dict[str:Zephyr]:
        """Request to the server to update the status from full response data."""
        try:
            try:
                device_list = await self.api.list_devices()
            except InvalidAuthError:
                # Token expired: log in again and retry once.
                try:
                    await self.api.login()
                except InvalidAuthError as err:
                    raise ConfigEntryAuthFailed(err) from err
                device_list = await self.api.list_devices()
        except (ZephyrException, ClientError, TimeoutError) as e:
            raise UpdateFailed(repr(e)) from e

        supported_devices = {}
        for device in device_list:
            if device.deviceModel in SUPPORTED_MODELS:
                supported_devices[device.device.groupID] = device
            else:
                _LOGGER.warning(f"Skipping unsupported device with model {device.deviceModel}")

        return supported_devices

    # def refresh_status(self) -> None:
    #     """Refresh current status."""
    #     self.async_set_updated_data(self.data)


async def async_setup_device_coordinator(
    hass: HomeAssistant, config_entry, client: BSKZephyrClient
) -> BSKDataUpdateCoordinator:
    """Create the coordinator; raises ConfigEntryNotReady if the first fetch fails."""
    coordinator = BSKDataUpdateCoordinator(hass, config_entry, client)
    # Entities are created from the first fetch, so a failure must retry setup
    # instead of continuing with no devices.
    await coordinator.async_config_entry_first_refresh()

    _LOGGER.debug(
        "Setup device's coordinator",
    )
    return coordinator
