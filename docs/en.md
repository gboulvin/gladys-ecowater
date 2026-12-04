# EcoWater

Connected EcoWater water softeners: salt level, water usage, regeneration.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **EcoWater** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and fill in:

- **EcoWater account email** and **password**: those of the EcoWater mobile app.
- **Account region**: Europe, or United States / Canada, depending on where the account was created.
- **Low salt alert (%)**: the level at which the "Salt level is low" trigger fires (20 % by default).
- **Refresh interval (s)**: how often the softeners are read (600 s by default, 300 s minimum).

Save, then use **Test the EcoWater connection** to check the account: it tells how many softeners were found.

The softener only talks to the EcoWater cloud, there is no local connection: Gladys needs internet access, and the integration cannot work offline.

## Usage

Each softener of the account is a device, to add from the discovery tab. Its features:

- salt level (%), days until out of salt, salt type;
- treated water available, water used today, average daily use (liters), water flow (m³/h);
- days since the last regeneration, regeneration status (none, scheduled, recharging), regeneration enabled.

The rock-removed counters of the Home Assistant integration are not exposed: Gladys has no unit for a mass.

## Scenes and dashboards

Scene triggers (each can be filtered on one softener):

- **Salt level is low**: the level dropped to the alert percentage. Variables: `salt_level`, `days_left`, `threshold`.
- **Regeneration started** and **Regeneration finished**. Variables: `salt_level`, `days_left`.

Scene action: **Refresh softener data** asks the softener to report fresh data (about 30 seconds) and returns `salt_level`, `water_used_today` and `regeneration_in_progress`.

Dashboard widget: **Water softener** shows the salt level, the water used today, the regeneration status and the days of salt left, with a button to refresh the data. Pick the softener in the widget settings (the first one by default).

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-ecowater/issues).

This integration is based on the [Home Assistant EcoWater integration](https://github.com/barleybobs/homeassistant-ecowater-softener) and uses the same unofficial cloud API.
