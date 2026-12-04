// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it
// (`gladys.getConfig()`) and notifies every change (`gladys.onConfigUpdated()`).
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest. The account email and password have none.
export const DEFAULT_CONFIG = {
  region: 'eu', // 'eu' | 'us': the EcoWater cloud the account belongs to
  // Percentage of salt under which the `salt_low` scene trigger fires.
  salt_alert_percent: 20,
  // Seconds between two reads of a softener. Gladys polls at most once a
  // minute: slower intervals are applied by skipping polls (see createPoller).
  poll_frequency: 600,
};

const numberOr = (value, fallback) => {
  const n = Number(value);
  return value === undefined || value === null || value === '' || !Number.isFinite(n)
    ? fallback
    : n;
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    email: typeof raw.email === 'string' ? raw.email.trim() : '',
    password: typeof raw.password === 'string' ? raw.password : '',
    region: raw.region === 'us' ? 'us' : 'eu',
    // Force the types: config may arrive as strings from a form.
    salt_alert_percent: numberOr(raw.salt_alert_percent, DEFAULT_CONFIG.salt_alert_percent),
    poll_frequency: numberOr(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency),
  };
}
