// -----------------------------------------------------------------------------
// Device type: WATER SOFTENER.
//
// One Gladys device per softener of the EcoWater account. The platform id is
// the serial number (DSN) of the softener, never its name (which the user can
// change in the EcoWater app): external ids are forever.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { REGEN_STATUS } from '../ecowater.js';

export const DEVICE_TYPE = 'softener';

// Scene trigger keys, as declared in the manifest `scene_triggers` field. Keys
// are forever: scenes store them.
export const SALT_LOW_TRIGGER = 'salt_low';
export const REGENERATION_STARTED_TRIGGER = 'regeneration_started';
export const REGENERATION_FINISHED_TRIGGER = 'regeneration_finished';
export const SCENE_TRIGGER_KEYS = [
  SALT_LOW_TRIGGER,
  REGENERATION_STARTED_TRIGGER,
  REGENERATION_FINISHED_TRIGGER,
];

// Feature keys, kept in one place so discovery and publication always agree.
// `reading` is the property of the parsed readings (see parseReadings).
const sensor = (key, name, reading, rest) => ({
  key,
  name,
  reading,
  read_only: true,
  has_feedback: false,
  keep_history: true,
  ...rest,
});
const volume = (key, name, reading) =>
  sensor(key, name, reading, {
    category: DEVICE_FEATURE_CATEGORIES.VOLUME_SENSOR,
    type: DEVICE_FEATURE_TYPES.VOLUME_SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.LITER,
    min: 0,
    max: 100000,
  });
const days = (key, name, reading) =>
  sensor(key, name, reading, {
    category: DEVICE_FEATURE_CATEGORIES.DURATION,
    type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
    unit: DEVICE_FEATURE_UNITS.DAYS,
    min: 0,
    max: 3650,
  });
const text = (key, name, reading) =>
  sensor(key, name, reading, {
    category: DEVICE_FEATURE_CATEGORIES.TEXT,
    type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
    min: 0,
    max: 0,
  });
const flag = (key, name, reading) =>
  sensor(key, name, reading, {
    category: DEVICE_FEATURE_CATEGORIES.SWITCH,
    type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
    min: 0,
    max: 1,
  });

export const FEATURES = {
  SALT_LEVEL: sensor('salt-level', 'Salt level', 'saltLevelPercent', {
    category: DEVICE_FEATURE_CATEGORIES.LEVEL_SENSOR,
    type: DEVICE_FEATURE_TYPES.LEVEL_SENSOR.LIQUID_LEVEL_PERCENT,
    unit: DEVICE_FEATURE_UNITS.PERCENT,
    min: 0,
    max: 100,
  }),
  SALT_DAYS_LEFT: days('salt-days-left', 'Days until out of salt', 'saltDaysLeft'),
  SALT_TYPE: text('salt-type', 'Salt type', 'saltType'),
  WATER_AVAILABLE: volume('water-available', 'Treated water available', 'waterAvailableLiters'),
  WATER_TODAY: volume('water-today', 'Water used today', 'waterUsedTodayLiters'),
  WATER_AVERAGE: volume('water-average', 'Average water used per day', 'waterDailyAverageLiters'),
  WATER_FLOW: sensor('water-flow', 'Water flow', 'waterFlowM3h', {
    category: DEVICE_FEATURE_CATEGORIES.VOLUME_SENSOR,
    type: DEVICE_FEATURE_TYPES.VOLUME_SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.CUBIC_METER_PER_HOUR,
    min: 0,
    max: 100,
  }),
  DAYS_SINCE_REGENERATION: days(
    'days-since-regeneration',
    'Days since last regeneration',
    'daysSinceRegeneration',
  ),
  REGENERATION_STATUS: text('regeneration-status', 'Regeneration status', 'regenerationStatus'),
  REGENERATION_ENABLED: flag('regeneration-enabled', 'Regeneration enabled', 'regenerationEnabled'),
};

/** The Gladys external ids of a softener (device and features). */
export function softenerIds(gladys, serial) {
  return gladys.externalIds(DEVICE_TYPE, serial);
}

/** The discovery payload of one softener. */
export function buildDevice(gladys, { serial, name }) {
  const ids = softenerIds(gladys, serial);
  return {
    name: `EcoWater ${name}`,
    external_id: ids.device,
    // Gladys polls once a minute at most: the user's own interval is applied
    // by the poller (createPoller in ./index.js).
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: Object.values(FEATURES).map(({ key, reading: _reading, ...feature }) => ({
      ...feature,
      external_id: ids.feature(key),
    })),
  };
}

/**
 * The states to publish for the readings: one per feature the softener
 * reported (a null reading is skipped, never published as 0).
 */
export function buildStates(gladys, serial, readings) {
  const ids = softenerIds(gladys, serial);
  const states = [];
  for (const feature of Object.values(FEATURES)) {
    const value = readings[feature.reading];
    if (value === null || value === undefined) {
      continue;
    }
    const id = ids.feature(feature.key);
    if (feature.category === DEVICE_FEATURE_CATEGORIES.TEXT) {
      // A batch entry carries a text state in `text`, a number in `state`.
      states.push({ device_feature_external_id: id, text: String(value) });
    } else {
      states.push({ device_feature_external_id: id, state: Number(value) });
    }
  }
  return states;
}

/**
 * Scene events to fire between two reads. Edge-based on purpose: one event per
 * transition, never one per poll (the core admits 300 events a minute), and
 * none on the first read (a restart is not a new event).
 */
export function detectEvents(gladys, serial, previous, next, config) {
  if (!previous) {
    return [];
  }
  const device = softenerIds(gladys, serial).device;
  const data = { device, salt_level: next.saltLevelPercent, days_left: next.saltDaysLeft };
  const events = [];
  const threshold = config.salt_alert_percent;
  if (
    previous.saltLevelPercent !== null &&
    next.saltLevelPercent !== null &&
    previous.saltLevelPercent > threshold &&
    next.saltLevelPercent <= threshold
  ) {
    events.push({ key: SALT_LOW_TRIGGER, data: { ...data, threshold } });
  }
  const wasRecharging = previous.regenerationStatus === REGEN_STATUS.RECHARGING;
  const isRecharging = next.regenerationStatus === REGEN_STATUS.RECHARGING;
  if (!wasRecharging && isRecharging) {
    events.push({ key: REGENERATION_STARTED_TRIGGER, data });
  }
  if (wasRecharging && !isRecharging && next.regenerationStatus !== null) {
    events.push({ key: REGENERATION_FINISHED_TRIGGER, data });
  }
  // `null` values are not valid in an event: drop them.
  return events.map(({ key, data: d }) => ({
    key,
    data: Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null)),
  }));
}
