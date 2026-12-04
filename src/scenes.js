// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), keyed by the action `key`.
// index.js registers each one with `gladys.onSceneAction(key, ...)`.
//
// Scene TRIGGERS are the other direction ("this happened"): they are fired
// while reading the softeners, see detectEvents in src/devices/softener.js.
//
// Rules: `fields` arrive resolved by the core; resolve the declared `outputs`
// (scalars only); throwing fails THIS action only; never fire a scene event as
// a consequence of an action, or a scene bound to it would loop.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { REGEN_STATUS } from './ecowater.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Ask the softener to report fresh data, then publish it. The ack is awaited
  // under the action's `timeout_seconds` (60 s in the manifest: the softener
  // takes about 30 s to answer).
  async refresh_data(service, { fields }) {
    logger.info(`Scene action refresh_data <- ${fields.device}`);
    const serial = service.serialOf(fields.device);
    if (!serial) {
      throw new Error('Unknown softener');
    }
    const readings = await service.poll(serial, { emitEvents: false, force: true });
    return {
      salt_level: readings.saltLevelPercent ?? 0,
      water_used_today: readings.waterUsedTodayLiters ?? 0,
      regeneration_in_progress: readings.regenerationStatus === REGEN_STATUS.RECHARGING,
    };
  },
};
