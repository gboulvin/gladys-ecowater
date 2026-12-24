# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

### Fixed

- An EcoWater server that never answers no longer blocks the integration for up to five minutes: every request now gives up after 15 seconds.

## [1.1.0] - 2026-12-04

### Added

- EcoWater water softeners through the EcoWater (Ayla) cloud: salt level, days until out of salt, salt type, treated water available, water used today, daily average, water flow, days since the last regeneration, regeneration status and regeneration enabled.
- Scene triggers `salt_low`, `regeneration_started` and `regeneration_finished`.
- Scene action `refresh_data` and dashboard widget `softener_status`.
- Configuration: account email and password, region (Europe or United States / Canada), low salt alert and refresh interval, with a "Test the EcoWater connection" button.
- Manifest texts and documentation in English, French, German and Spanish, and a cover image.

### Changed

- Upgraded to the latest `@gladysassistant/integration-sdk` (0.16.1, already the version of the template).

### Removed

- The template demo devices (weather station, plug, light, switch, camera, motion sensor), the Open-Meteo example and their manifest entries, tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-ecowater/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-ecowater/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-ecowater/releases/tag/v1.1.0
