// -----------------------------------------------------------------------------
// Softener service: the link between the EcoWater cloud and Gladys.
//
//   - discover(): list the softeners of the account, as discovery payloads;
//   - poll(serial): read a softener, publish its states, fire its scene events;
//   - the last readings are kept in memory for the widget and the scene action.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { EcoWaterClient } from '../ecowater.js';
import { buildDevice, buildStates, detectEvents, softenerIds } from './softener.js';

export { SCENE_TRIGGER_KEYS } from './softener.js';

const logger = createLogger({ name: 'softener' });

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 600 s interval does not slip to 660 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

export class SoftenerService {
  /**
   * @param gladys the SDK instance
   * @param {{ clientFactory?: (config: object) => EcoWaterClient }} [options]
   */
  constructor(gladys, { clientFactory = (config) => new EcoWaterClient(config) } = {}) {
    this.gladys = gladys;
    this.clientFactory = clientFactory;
    this.config = null;
    this.client = null;
    // serial -> { name }
    this.softeners = new Map();
    // serial -> last readings
    this.readings = new Map();
    this.lastPolls = new Map();
  }

  /** Apply a (new) normalized config: the next request signs in again. */
  configure(config) {
    this.config = config;
    this.client = this.clientFactory(config);
  }

  get configured() {
    return Boolean(this.config?.email && this.config?.password);
  }

  /** Find the softeners of the account and the discovery payloads. */
  async discover() {
    if (!this.configured) {
      return [];
    }
    const found = await this.client.listSofteners();
    this.softeners = new Map(found.map((softener) => [softener.serial, softener]));
    return found.map((softener) => buildDevice(this.gladys, softener));
  }

  /** The serial of the softener behind a Gladys device external_id. */
  serialOf(externalId) {
    for (const serial of this.softeners.keys()) {
      if (softenerIds(this.gladys, serial).device === externalId) {
        return serial;
      }
    }
    return undefined;
  }

  /**
   * Read a softener and publish what it reports. `emitEvents: false` for a read
   * a scene action asked for: an action never fires a scene event itself.
   */
  async poll(serial, { emitEvents = true, force = false } = {}) {
    const readings = await this.client.readSoftener(serial, { force });
    const previous = this.readings.get(serial);
    this.readings.set(serial, readings);
    this.lastPolls.set(serial, Date.now());
    await this.gladys.publishStates(buildStates(this.gladys, serial, readings));
    if (emitEvents) {
      for (const { key, data } of detectEvents(
        this.gladys,
        serial,
        previous,
        readings,
        this.config,
      )) {
        logger.info(`Scene event ${key}`);
        await this.gladys.publishSceneEvent(key, data);
      }
    }
    return readings;
  }

  /**
   * `onPoll` dispatcher: reads the softener at the refresh interval of the
   * config. Resolves `true` when it was read, `false` when skipped. A failed
   * read is retried at the next poll.
   */
  async onPoll(device) {
    const serial = this.serialOf(device.external_id);
    if (!serial || !this.configured) {
      return false;
    }
    const lastRead = this.lastPolls.get(serial);
    if (
      lastRead !== undefined &&
      Date.now() - lastRead < this.config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await this.poll(serial);
    return true;
  }

  /** Read every known softener once (after a connection or a config change). */
  async pollAll() {
    for (const serial of this.softeners.keys()) {
      try {
        await this.poll(serial);
      } catch (err) {
        logger.error(`Initial read of ${serial} failed`, err);
      }
    }
  }
}
