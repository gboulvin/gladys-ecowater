import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EcoWaterClient,
  EcoWaterError,
  REFRESH_WAIT_MS,
  REGEN_STATUS,
  parseReadings,
} from '../src/ecowater.js';
import { RAW_PROPERTIES, fakeFetch, toAylaList } from './fixtures.js';

const propsOf = (raw) =>
  Object.fromEntries(Object.entries(raw).map(([name, value]) => [name, { value }]));

const clientWith = (fetchDouble, account = {}) => {
  const sleeps = [];
  const client = new EcoWaterClient(
    { email: 'me@example.com', password: 'pw', ...account },
    { fetchImpl: fetchDouble.impl, sleep: async (ms) => sleeps.push(ms) },
  );
  return { client, sleeps };
};

test('parseReadings converts the softener units to the ones Gladys knows', () => {
  const readings = parseReadings(propsOf(RAW_PROPERTIES));
  assert.equal(readings.saltLevelPercent, 50, 'model 80501 holds 40 tenths');
  assert.equal(readings.saltDaysLeft, 42);
  assert.equal(readings.saltType, 'NaCl');
  assert.equal(readings.waterAvailableLiters, 378.5);
  assert.equal(readings.waterUsedTodayLiters, 189.3);
  assert.equal(readings.waterDailyAverageLiters, 302.8);
  assert.equal(readings.waterFlowM3h, 0.568);
  assert.equal(readings.daysSinceRegeneration, 3);
  assert.equal(readings.regenerationStatus, REGEN_STATUS.NONE);
  assert.equal(readings.regenerationEnabled, true);
  assert.equal(readings.model, 'Ecowater ERR3500');
});

test('parseReadings uses an 80 tenths tank by default and caps at 100 %', () => {
  const readings = parseReadings(
    propsOf({ ...RAW_PROPERTIES, model_id: '1234', salt_level_tenths: 120, salt_type_enum: 1 }),
  );
  assert.equal(readings.saltLevelPercent, 100);
  assert.equal(readings.saltType, 'KCl');
});

test('parseReadings maps the regeneration states and leaves missing values null', () => {
  assert.equal(
    parseReadings(propsOf({ regen_status_enum: 1 })).regenerationStatus,
    REGEN_STATUS.SCHEDULED,
  );
  assert.equal(
    parseReadings(propsOf({ regen_status_enum: 2 })).regenerationStatus,
    REGEN_STATUS.RECHARGING,
  );
  const empty = parseReadings({});
  assert.equal(empty.saltLevelPercent, null);
  assert.equal(empty.waterUsedTodayLiters, null);
  assert.equal(empty.regenerationStatus, null);
  assert.equal(empty.regenerationEnabled, null);
});

test('the client signs in with the account of the region and lists only softeners', async () => {
  const fetchDouble = fakeFetch();
  const { client } = clientWith(fetchDouble, { region: 'us' });
  const softeners = await client.listSofteners();
  assert.deepEqual(softeners, [{ serial: 'AC000W1', name: 'Cellar' }]);
  const [signIn, list] = fetchDouble.calls;
  assert.equal(signIn.url, 'https://user-field.aylanetworks.com/users/sign_in.json');
  assert.equal(JSON.parse(signIn.body).user.email, 'me@example.com');
  assert.equal(list.url, 'https://ads-field.aylanetworks.com/apiv1/devices.json');
  assert.equal(list.headers.Authorization, 'auth_token tok');
});

test('the client uses the European cloud by default', async () => {
  const fetchDouble = fakeFetch();
  await clientWith(fetchDouble).client.listSofteners();
  assert.match(fetchDouble.calls[0].url, /user-field-eu/);
  assert.match(fetchDouble.calls[1].url, /ads-eu/);
});

test('a refused sign-in and missing credentials are reported without the password', async () => {
  const refused = clientWith(fakeFetch({ status: { signIn: 401 } })).client;
  await assert.rejects(refused.listSofteners(), (err) => {
    assert.ok(err instanceof EcoWaterError);
    assert.match(err.message, /HTTP 401/);
    assert.ok(!err.message.includes('pw'));
    return true;
  });
  const empty = clientWith(fakeFetch(), { email: '', password: '' }).client;
  await assert.rejects(empty.listSofteners(), /Missing EcoWater account/);
});

test('the client signs in again once when the token is refused', async () => {
  let first = true;
  const base = fakeFetch();
  const fetchDouble = {
    calls: base.calls,
    impl: async (url, init) => {
      if (url.endsWith('/apiv1/devices.json') && first) {
        first = false;
        base.calls.push({ url, method: 'GET' });
        return { ok: false, status: 401, json: async () => ({}) };
      }
      return base.impl(url, init);
    },
  };
  const softeners = await clientWith(fetchDouble).client.listSofteners();
  assert.equal(softeners.length, 1);
  assert.equal(base.calls.filter((c) => c.url.endsWith('/sign_in.json')).length, 2);
});

test('fresh data is read once, without asking the softener to report', async () => {
  const fetchDouble = fakeFetch({ updatedAt: '2026-01-01T00:00:00Z' });
  const { client, sleeps } = clientWith(fetchDouble);
  const readings = await client.readSoftener('AC000W1', {
    now: Date.parse('2026-01-01T00:02:00Z'),
  });
  assert.equal(readings.saltLevelPercent, 50);
  assert.equal(sleeps.length, 0);
  assert.equal(
    fetchDouble.calls.filter((c) => c.method === 'POST' && c.url.includes('datapoints')).length,
    0,
  );
});

test('stale data makes the softener report again, then is read a second time', async () => {
  const fetchDouble = fakeFetch({ updatedAt: '2026-01-01T00:00:00Z' });
  const { client, sleeps } = clientWith(fetchDouble);
  await client.readSoftener('AC000W1', { now: Date.parse('2026-01-01T01:00:00Z') });
  const posts = fetchDouble.calls.filter(
    (c) => c.method === 'POST' && c.url.includes('datapoints'),
  );
  assert.equal(posts.length, 1);
  assert.match(posts[0].url, /properties\/get_frequent_data\/datapoints\.json$/);
  assert.deepEqual(JSON.parse(posts[0].body), { datapoint: { value: 1 } });
  assert.deepEqual(sleeps, [REFRESH_WAIT_MS]);
  assert.equal(fetchDouble.calls.filter((c) => c.url.endsWith('/properties.json')).length, 2);
});

test('force asks the softener to report even when the data is fresh', async () => {
  const fetchDouble = fakeFetch({ updatedAt: '2026-01-01T00:00:00Z' });
  const { client, sleeps } = clientWith(fetchDouble);
  await client.readSoftener('AC000W1', { force: true, now: Date.parse('2026-01-01T00:01:00Z') });
  assert.equal(sleeps.length, 1);
});

test('a failing property read throws', async () => {
  const { client } = clientWith(fakeFetch({ status: { properties: 500 } }));
  await assert.rejects(client.readProperties('AC000W1'), /HTTP 500/);
});

test('toAylaList round-trips through readProperties', async () => {
  const { client } = clientWith(fakeFetch({ props: { salt_level_tenths: 5 } }));
  const props = await client.readProperties('AC000W1');
  assert.equal(props.salt_level_tenths.value, 5);
  assert.equal(toAylaList({ a: 1 })[0].property.name, 'a');
});

test('every request carries a deadline, so a silent cloud cannot block the integration', async () => {
  const fetchDouble = fakeFetch();
  const { client } = clientWith(fetchDouble);
  await client.readSoftener('AC000W000000001', { force: true });
  assert.ok(fetchDouble.calls.length >= 3);
  for (const call of fetchDouble.calls) {
    assert.ok(call.signal instanceof AbortSignal, `${call.method} ${call.url} has no signal`);
  }
});
