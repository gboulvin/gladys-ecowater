// Raw Ayla properties of a softener, as properties.json returns them.
export const RAW_PROPERTIES = {
  model_description: 'Ecowater ERR3500',
  base_software_version: '1.2.3',
  model_id: '80501',
  salt_level_tenths: 20, // 20 / 40 = 50 %
  out_of_salt_estimate_days: 42,
  salt_type_enum: 0,
  treated_water_avail_gals: 100,
  gallons_used_today: 50,
  avg_daily_use_gals: 80,
  current_water_flow_gpm: 25, // tenths of gpm
  days_since_last_regen: 3,
  regen_status_enum: 0,
  regen_enable_enum: 1,
};

export const toAylaList = (props, updatedAt = '2026-01-01T00:00:00Z') =>
  Object.entries(props).map(([name, value]) => ({
    property: { name, value, data_updated_at: updatedAt },
  }));

// A fetch double answering the Ayla endpoints; records the requests.
export function fakeFetch({ props = RAW_PROPERTIES, updatedAt, status = {}, devices } = {}) {
  const calls = [];
  const impl = async (url, init = {}) => {
    calls.push({
      url,
      method: init.method ?? 'GET',
      headers: init.headers,
      body: init.body,
      signal: init.signal,
    });
    const json = (body, code = 200) => ({ ok: code < 400, status: code, json: async () => body });
    if (url.endsWith('/users/sign_in.json')) {
      return status.signIn ? json({}, status.signIn) : json({ access_token: 'tok' });
    }
    if (url.endsWith('/apiv1/devices.json')) {
      return json(
        devices ?? [
          { device: { dsn: 'AC000W1', oem_model: 'EWS-R3500', product_name: 'Cellar' } },
          { device: { dsn: 'OTHER', oem_model: 'XYZ', product_name: 'Not a softener' } },
        ],
      );
    }
    if (url.endsWith('/properties.json')) {
      return status.properties ? json({}, status.properties) : json(toAylaList(props, updatedAt));
    }
    if (url.endsWith('/datapoints.json')) {
      return json({});
    }
    return json({}, 404);
  };
  return { impl, calls };
}
