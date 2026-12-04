import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { readFile } from 'node:fs/promises';
import { SoftenerService, SCENE_TRIGGER_KEYS } from '../src/devices/index.js';
import { FEATURES, buildDevice, buildStates, detectEvents } from '../src/devices/softener.js';
import { ACTIONS } from '../src/actions.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { REFRESH_ACTION, SOFTENER_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { REGEN_STATUS, parseReadings } from '../src/ecowater.js';
import { normalizeConfig } from '../src/config.js';
import { RAW_PROPERTIES } from './fixtures.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const SERIAL = 'AC000W1';
const config = normalizeConfig({ email: 'me@example.com', password: 'pw', salt_alert_percent: 20 });
const readingsOf = (overrides = {}) =>
  parseReadings(
    Object.fromEntries(
      Object.entries({ ...RAW_PROPERTIES, ...overrides }).map(([k, v]) => [k, { value: v }]),
    ),
  );

// A cloud double returning the queued readings, one per read.
function makeService({ queue = [readingsOf()], gladys = createFakeGladys() } = {}) {
  const reads = [];
  const client = {
    listSofteners: async () => [{ serial: SERIAL, name: 'Cellar' }],
    readSoftener: async (serial, options) => {
      reads.push({ serial, ...options });
      return queue.length > 1 ? queue.shift() : queue[0];
    },
  };
  const service = new SoftenerService(gladys, { clientFactory: () => client });
  service.configure(config);
  return { service, gladys, reads, client };
}

test('Gladys accepts the discovery payload, one device per softener', async () => {
  const { service, gladys } = makeService();
  await gladys.publishDiscoveredDevices(await service.discover());
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  const [device] = gladys.fake.discoveredDevices;
  assert.equal(device.external_id, gladys.externalIds('softener', SERIAL).device);
  assert.equal(device.name, 'EcoWater Cellar');
  assert.equal(device.features.length, Object.keys(FEATURES).length);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  const device = buildDevice(gladys, { serial: SERIAL, name: 'Cellar' });
  const ids = new Set();
  for (const feature of device.features) {
    for (const column of ['name', 'min', 'max', 'read_only', 'has_feedback']) {
      assert.notEqual(feature[column], undefined, `${feature.external_id} lacks ${column}`);
    }
    assert.ok(feature.min <= feature.max);
    assert.equal(feature.read_only, true);
    assert.equal(feature.reading, undefined, 'the internal reading key never leaves');
    ids.add(feature.external_id);
  }
  assert.equal(ids.size, device.features.length, 'external ids are unique');
});

test('without credentials nothing is discovered and the cloud is not called', async () => {
  const { service } = makeService();
  service.configure(normalizeConfig());
  assert.equal(service.configured, false);
  assert.deepEqual(await service.discover(), []);
});

test('polling publishes a state per reported feature, text states as `text`', async () => {
  const { service, gladys } = makeService();
  await service.discover();
  await service.poll(SERIAL);
  const ids = gladys.externalIds('softener', SERIAL);
  const entryOf = (feature) =>
    gladys.fake.states.find((s) => s.device_feature_external_id === ids.feature(feature.key));
  const stateOf = (feature) => entryOf(feature).state;
  assert.equal(stateOf(FEATURES.SALT_LEVEL), 50);
  assert.equal(stateOf(FEATURES.WATER_TODAY), 189.3);
  assert.equal(entryOf(FEATURES.REGENERATION_STATUS).text, 'none');
  assert.equal(stateOf(FEATURES.REGENERATION_ENABLED), 1);
});

test('a reading the softener did not report is skipped, never published as 0', () => {
  const gladys = createFakeGladys();
  const states = buildStates(gladys, SERIAL, parseReadings({}));
  assert.deepEqual(states, []);
});

test('the poller reads a softener at the refresh interval of the config', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const { service, reads } = makeService();
  await service.discover();
  const device = { external_id: service.gladys.externalIds('softener', SERIAL).device };
  assert.equal(await service.onPoll(device), true);
  t.mock.timers.tick(60_000);
  assert.equal(await service.onPoll(device), false, 'a minute later: not due');
  t.mock.timers.tick(540_000);
  assert.equal(await service.onPoll(device), true, '10 minutes later: due');
  assert.equal(reads.length, 2);
});

test('the poller retries a failed read at the next poll and ignores unknown devices', async () => {
  const { service, client } = makeService();
  await service.discover();
  const device = { external_id: service.gladys.externalIds('softener', SERIAL).device };
  const read = client.readSoftener;
  client.readSoftener = async () => {
    throw new Error('cloud down');
  };
  await assert.rejects(service.onPoll(device), /cloud down/);
  client.readSoftener = read;
  assert.equal(await service.onPoll(device), true);
  assert.equal(await service.onPoll({ external_id: 'softener:nope' }), false);
});

test('the salt_low event fires once, when the level crosses the threshold', () => {
  const gladys = createFakeGladys();
  const at = (tenths) => readingsOf({ model_id: '1234', salt_level_tenths: tenths }); // of 80
  const events = (prev, next) => detectEvents(gladys, SERIAL, prev, next, config);
  assert.deepEqual(events(undefined, at(8)), [], 'no event on the first read');
  assert.deepEqual(events(at(40), at(30)), [], 'still above 20 %');
  const crossed = events(at(20), at(16)); // 25 % -> 20 %
  assert.equal(crossed.length, 1);
  assert.equal(crossed[0].key, 'salt_low');
  assert.equal(crossed[0].data.salt_level, 20);
  assert.equal(crossed[0].data.threshold, 20);
  assert.deepEqual(events(at(16), at(8)), [], 'already low: no repeat');
});

test('regeneration events fire on the start and on the end only', () => {
  const gladys = createFakeGladys();
  const idle = readingsOf({ regen_status_enum: 0 });
  const running = readingsOf({ regen_status_enum: 2 });
  const keys = (prev, next) => detectEvents(gladys, SERIAL, prev, next, config).map((e) => e.key);
  assert.deepEqual(keys(idle, running), ['regeneration_started']);
  assert.deepEqual(keys(running, running), []);
  assert.deepEqual(keys(running, idle), ['regeneration_finished']);
  assert.deepEqual(keys(idle, readingsOf({ regen_status_enum: 1 })), []);
});

test('polling publishes the events, and only with keys the trigger declares', async () => {
  const { service, gladys } = makeService({
    queue: [readingsOf({ regen_status_enum: 0 }), readingsOf({ regen_status_enum: 2 })],
  });
  await service.discover();
  await service.poll(SERIAL);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'first read: no event');
  await service.poll(SERIAL);
  assert.equal(gladys.fake.sceneEvents.length, 1);
  const { key, data } = gladys.fake.sceneEvents[0];
  assert.equal(key, 'regeneration_started');
  const trigger = manifest.scene_triggers.find((entry) => entry.key === key);
  const allowed = new Set([...trigger.fields, ...trigger.variables].map((entry) => entry.key));
  for (const dataKey of Object.keys(data)) {
    assert.ok(allowed.has(dataKey), `"${dataKey}" is neither a filter nor a variable`);
  }
  assert.equal(data.device, gladys.externalIds('softener', SERIAL).device);
});

test('every trigger is fired by detectEvents', () => {
  const gladys = createFakeGladys();
  const all = [
    ...detectEvents(
      gladys,
      SERIAL,
      readingsOf({ model_id: '1234', salt_level_tenths: 40, regen_status_enum: 0 }),
      readingsOf({ model_id: '1234', salt_level_tenths: 8, regen_status_enum: 2 }),
      config,
    ),
    ...detectEvents(
      gladys,
      SERIAL,
      readingsOf({ regen_status_enum: 2 }),
      readingsOf({ regen_status_enum: 0 }),
      config,
    ),
  ].map((e) => e.key);
  assert.deepEqual(new Set(all), new Set(SCENE_TRIGGER_KEYS));
});

test('the refresh_data scene action forces a read, returns the outputs, fires no event', async () => {
  const { service, gladys, reads } = makeService({
    queue: [readingsOf({ regen_status_enum: 0 }), readingsOf({ regen_status_enum: 2 })],
  });
  await service.discover();
  await service.poll(SERIAL);
  const device = gladys.externalIds('softener', SERIAL).device;
  const outputs = await SCENE_ACTIONS.refresh_data(service, { fields: { device } });
  assert.equal(reads.at(-1).force, true);
  assert.deepEqual(outputs, {
    salt_level: 50,
    water_used_today: 189.3,
    regeneration_in_progress: true,
  });
  assert.equal(gladys.fake.sceneEvents.length, 0, 'an action never fires a scene event');
  const declared = manifest.scene_actions.find((a) => a.key === 'refresh_data').outputs;
  assert.deepEqual(Object.keys(outputs).sort(), declared.map((o) => o.key).sort());
});

test('the refresh_data scene action fails on an unknown softener', async () => {
  const { service } = makeService();
  await service.discover();
  await assert.rejects(
    SCENE_ACTIONS.refresh_data(service, { fields: { device: 'softener:nope' } }),
    /Unknown softener/,
  );
});

test('the test_connection action counts the softeners, or explains what is missing', async () => {
  const { service } = makeService();
  const message = await ACTIONS.test_connection(service);
  assert.match(message.en, /1 softener/);
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.ok(message[lang]);
  }
  service.configure(normalizeConfig());
  assert.match((await ACTIONS.test_connection(service)).en, /first/);
});

const getContent = (service, settings = {}) =>
  WIDGETS[SOFTENER_STATUS_WIDGET].get(service, { settings, language: 'en', units: 'metric' });

test('the widget content is rendered exactly as sent, with and without readings', async () => {
  const { service } = makeService();
  await service.discover();
  assert.deepEqual(validateWidgetContent(await getContent(service)), []);
  await service.poll(SERIAL);
  const content = await getContent(service);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.ok(content.components.some((c) => c.type === 'status'));
});

test('a low-salt and a regenerating softener are flagged with the warning color', async () => {
  const { service } = makeService({
    queue: [readingsOf({ regen_status_enum: 2, out_of_salt_estimate_days: 3 })],
  });
  await service.discover();
  await service.poll(SERIAL);
  const status = (await getContent(service)).components.find((c) => c.type === 'status');
  assert.equal(status.items.filter((item) => item.color === 'warning').length, 2);
});

test('the widget explains when no softener was found', async () => {
  const { service } = makeService();
  const content = await getContent(service);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('the live tiles reference features the integration publishes', async () => {
  const { service, gladys } = makeService();
  const [device] = await service.discover();
  const featureIds = new Set(device.features.map((f) => f.external_id));
  const tiles = (await getContent(service)).components.filter((c) => c.device_feature);
  assert.ok(tiles.length > 0);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
  assert.ok(gladys);
});

test('the widget shows the softener chosen in its settings', async () => {
  const { service, gladys } = makeService();
  await service.discover();
  const device = gladys.externalIds('softener', SERIAL).device;
  const content = await getContent(service, { device });
  assert.match(content.components[0].device_feature, /salt-level/);
});

test('the widget button refreshes the data and answers a short toast', async () => {
  const { service, reads } = makeService();
  await service.discover();
  const button = (await getContent(service)).components.find((c) => c.type === 'button');
  assert.equal(button.action.key, REFRESH_ACTION);
  const message = await WIDGETS[SOFTENER_STATUS_WIDGET].action(service, {
    actionKey: button.action.key,
    params: button.action.params,
  });
  assert.ok(message.en.length <= 200);
  assert.equal(reads.at(-1).force, true);
});

test('an unknown widget action or softener fails, so the user sees the error', async () => {
  const { service } = makeService();
  await service.discover();
  const { action } = WIDGETS[SOFTENER_STATUS_WIDGET];
  await assert.rejects(action(service, { actionKey: 'nope', params: {} }), /Unknown widget action/);
  await assert.rejects(
    action(service, { actionKey: REFRESH_ACTION, params: { serial: 'nope' } }),
    /Unknown softener/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
  assert.equal(REGEN_STATUS.NONE, 'none');
});
