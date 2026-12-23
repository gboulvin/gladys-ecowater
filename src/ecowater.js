// -----------------------------------------------------------------------------
// EcoWater cloud client.
//
// EcoWater softeners report to the Ayla Networks IoT cloud, the one behind the
// EcoWater mobile app. There is no local API: the softener only talks to that
// cloud, so this integration is cloud-only. The endpoints and the property
// names below are those the Home Assistant integration relies on
// (ecowater-softener / ayla-iot-unofficial); they are not an official API.
//
// `fetch` is injectable so the tests never touch the network.
// -----------------------------------------------------------------------------

// Public application credentials of the EcoWater mobile app (the same for
// every user; they identify the app, not the account).
const APP_ID = 'ecowater-mobile-id';
const APP_SECRET = 'ecowater-mobile-9026832';

export const REGIONS = {
  eu: {
    user: 'https://user-field-eu.aylanetworks.com',
    ads: 'https://ads-eu.aylanetworks.com',
  },
  us: {
    user: 'https://user-field.aylanetworks.com',
    ads: 'https://ads-field.aylanetworks.com',
  },
};

// Property the app writes to make the softener report fresh data.
const REFRESH_PROPERTY = 'get_frequent_data';

// Deadline of every request: `fetch` alone waits up to 5 minutes for a silent
// server.
export const REQUEST_TIMEOUT_MS = 15_000;
// Data older than this is stale: the softener is asked to report again.
export const STALE_AFTER_MS = 5 * 60 * 1000;
// Time the softener needs to answer a refresh request.
export const REFRESH_WAIT_MS = 30 * 1000;

const GALLON_L = 3.785411784;
const GPM_TO_M3H = 0.2271247;
const DEFAULT_SALT_TENTHS_MAX = 80;
// Models whose salt tank is not the default 80 tenths (from the HA library).
const SALT_TENTHS_MAX = {
  79801: 50,
  80501: 40,
  80601: 50,
  80701: 50,
  81301: 40,
  81302: 50,
  81404: 50,
  81406: 50,
  82201: 40,
  82301: 50,
  82401: 50,
  82501: 50,
  82601: 50,
  82602: 40,
  82701: 50,
  82702: 50,
  83901: 50,
  89604: 50,
  91004: 50,
  91006: 50,
  93004: 50,
  93006: 50,
  93501: 40,
  93502: 50,
  99104: 50,
  99106: 50,
  99601: 40,
  99602: 50,
  104704: 50,
  104706: 50,
  105201: 40,
  105202: 50,
  107201: 40,
  107202: 50,
  114204: 50,
  114206: 50,
  117404: 50,
  117406: 50,
};

export const REGEN_STATUS = { NONE: 'none', SCHEDULED: 'scheduled', RECHARGING: 'recharging' };
const REGEN_STATUS_BY_ENUM = [REGEN_STATUS.NONE, REGEN_STATUS.SCHEDULED, REGEN_STATUS.RECHARGING];

const round = (value, digits) => Number(value.toFixed(digits));

/**
 * Turn the raw Ayla properties into the readings the integration publishes,
 * in the units Gladys knows (liters, m³/h, percent, days).
 * @param {Record<string, { value: unknown, updatedAt?: string }>} props
 */
export function parseReadings(props) {
  const value = (name) => props[name]?.value;
  const number = (name) => {
    const n = Number(value(name));
    return value(name) === undefined || value(name) === null || !Number.isFinite(n) ? null : n;
  };
  const scaled = (name, factor, digits) => {
    const n = number(name);
    return n === null ? null : round(n * factor, digits);
  };

  const saltTenths = number('salt_level_tenths');
  const saltMax = SALT_TENTHS_MAX[String(value('model_id'))] ?? DEFAULT_SALT_TENTHS_MAX;
  const regenEnum = number('regen_status_enum');
  const regenEnable = number('regen_enable_enum');
  const saltType = number('salt_type_enum');

  return {
    model: value('model_description') ?? null,
    softwareVersion: value('base_software_version') ?? null,
    saltLevelPercent:
      saltTenths === null ? null : round(Math.min(100, (saltTenths * 100) / saltMax), 1),
    saltDaysLeft: number('out_of_salt_estimate_days'),
    saltType: saltType === null ? null : saltType === 0 ? 'NaCl' : 'KCl',
    waterAvailableLiters: scaled('treated_water_avail_gals', GALLON_L, 1),
    waterUsedTodayLiters: scaled('gallons_used_today', GALLON_L, 1),
    waterDailyAverageLiters: scaled('avg_daily_use_gals', GALLON_L, 1),
    // The softener reports tenths of gallons per minute.
    waterFlowM3h: scaled('current_water_flow_gpm', GPM_TO_M3H / 10, 3),
    daysSinceRegeneration: number('days_since_last_regen'),
    regenerationStatus:
      regenEnum === null ? null : (REGEN_STATUS_BY_ENUM[regenEnum] ?? REGEN_STATUS.RECHARGING),
    regenerationEnabled: regenEnable === null ? null : regenEnable === 1,
    dataUpdatedAt: props.gallons_used_today?.updatedAt ?? null,
  };
}

export class EcoWaterError extends Error {}

/**
 * Client of the cloud for ONE account. It signs in lazily and again when the
 * token is refused.
 */
export class EcoWaterClient {
  constructor({ email, password, region = 'eu' }, { fetchImpl = fetch, sleep } = {}) {
    this.email = email;
    this.password = password;
    this.endpoints = REGIONS[region] ?? REGIONS.eu;
    this.fetch = fetchImpl;
    this.sleep = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.token = null;
  }

  async signIn() {
    if (!this.email || !this.password) {
      throw new EcoWaterError('Missing EcoWater account email or password');
    }
    const response = await this.fetch(`${this.endpoints.user}/users/sign_in.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        user: {
          email: this.email,
          password: this.password,
          application: { app_id: APP_ID, app_secret: APP_SECRET },
        },
      }),
    });
    if (!response.ok) {
      throw new EcoWaterError(`EcoWater sign-in refused (HTTP ${response.status})`);
    }
    const body = await response.json();
    if (!body?.access_token) {
      throw new EcoWaterError('EcoWater sign-in returned no token');
    }
    this.token = body.access_token;
  }

  // GET or POST on the device API, signing in again once on a 401.
  async request(method, path, body) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (!this.token) {
        await this.signIn();
      }
      const response = await this.fetch(`${this.endpoints.ads}${path}`, {
        method,
        headers: {
          Authorization: `auth_token ${this.token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.status === 401 && attempt === 0) {
        this.token = null;
        continue;
      }
      if (!response.ok) {
        throw new EcoWaterError(`EcoWater request failed (HTTP ${response.status})`);
      }
      return response.json();
    }
    throw new EcoWaterError('EcoWater request refused');
  }

  /** The softeners of the account: `[{ serial, name }]` (models start with EWS). */
  async listSofteners() {
    const devices = await this.request('GET', '/apiv1/devices.json');
    return devices
      .map((entry) => entry.device)
      .filter((device) => device?.dsn && String(device.oem_model ?? '').startsWith('EWS'))
      .map((device) => ({ serial: device.dsn, name: device.product_name || device.dsn }));
  }

  async readProperties(serial) {
    const list = await this.request(
      'GET',
      `/apiv1/dsns/${encodeURIComponent(serial)}/properties.json`,
    );
    const props = {};
    for (const { property } of list) {
      props[property.name] = { value: property.value, updatedAt: property.data_updated_at };
    }
    return props;
  }

  /** Ask the softener to report again (what the mobile app does when opened). */
  async requestRefresh(serial) {
    await this.request(
      'POST',
      `/apiv1/dsns/${encodeURIComponent(serial)}/properties/${REFRESH_PROPERTY}/datapoints.json`,
      { datapoint: { value: 1 } },
    );
  }

  /**
   * Read a softener. Stale data triggers a refresh request, then one more read
   * after the softener had the time to answer (`force` does it regardless).
   */
  async readSoftener(serial, { force = false, now = Date.now() } = {}) {
    let props = await this.readProperties(serial);
    const updatedAt = Date.parse(props.gallons_used_today?.updatedAt ?? '');
    if (force || !Number.isFinite(updatedAt) || now - updatedAt > STALE_AFTER_MS) {
      await this.requestRefresh(serial);
      await this.sleep(REFRESH_WAIT_MS);
      props = await this.readProperties(serial);
    }
    return parseReadings(props);
  }
}
