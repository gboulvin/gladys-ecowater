// -----------------------------------------------------------------------------
// Dashboard widgets (manifest `widgets`).
//
// Each entry of WIDGETS is keyed by the widget `key` and exposes:
//   - get(service, { settings, language, units }): the declarative content,
//     registered by index.js with `gladys.onWidgetGet(key, ...)`;
//   - action(service, { actionKey, params }) (optional): a tapped `button`.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { REGEN_STATUS } from './ecowater.js';
import { FEATURES, softenerIds } from './devices/softener.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const SOFTENER_STATUS_WIDGET = 'softener_status';
// Key of the `button` action the content declares.
export const REFRESH_ACTION = 'refresh';

const REGEN_LABELS = {
  [REGEN_STATUS.NONE]: {
    value: { en: 'None', fr: 'Aucune', de: 'Keine', es: 'Ninguna' },
    color: WIDGET_COLORS.SUCCESS,
  },
  [REGEN_STATUS.SCHEDULED]: {
    value: { en: 'Scheduled', fr: 'Programmée', de: 'Geplant', es: 'Programada' },
    color: WIDGET_COLORS.INFO,
  },
  [REGEN_STATUS.RECHARGING]: {
    value: { en: 'In progress', fr: 'En cours', de: 'Läuft', es: 'En curso' },
    color: WIDGET_COLORS.WARNING,
  },
};

// The softener the widget shows: the one chosen in its settings, else the first.
function pickSerial(service, settings) {
  return service.serialOf(settings?.device) ?? service.softeners.keys().next().value;
}

export const WIDGETS = {
  [SOFTENER_STATUS_WIDGET]: {
    async get(service, { settings }) {
      logger.debug(`onWidgetGet <- ${SOFTENER_STATUS_WIDGET}`);
      const serial = pickSerial(service, settings);
      if (!serial) {
        return {
          ttl_seconds: 60,
          components: [
            {
              type: 'text',
              text: {
                en: 'No softener found: check the EcoWater account in the integration settings.',
                fr: "Aucun adoucisseur trouvé : vérifiez le compte EcoWater dans les réglages de l'intégration.",
                de: 'Kein Enthärter gefunden: Prüfen Sie das EcoWater-Konto in den Einstellungen.',
                es: 'No se encontró ningún descalcificador: revise la cuenta EcoWater en los ajustes.',
              },
            },
          ],
        };
      }
      const ids = softenerIds(service.gladys, serial);
      const readings = service.readings.get(serial);
      const items = [];
      if (readings?.regenerationStatus) {
        items.push({
          label: { en: 'Regeneration', fr: 'Régénération', de: 'Regeneration', es: 'Regeneración' },
          icon: 'refresh-cw',
          ...REGEN_LABELS[readings.regenerationStatus],
        });
      }
      if (readings?.saltDaysLeft !== null && readings?.saltDaysLeft !== undefined) {
        items.push({
          label: {
            en: 'Days of salt left',
            fr: 'Jours de sel restants',
            de: 'Verbleibende Salztage',
            es: 'Días de sal restantes',
          },
          icon: 'calendar',
          value: readings.saltDaysLeft,
          color: readings.saltDaysLeft <= 7 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
        });
      }
      return {
        // Live tiles follow the published states; the rows below only change
        // when a poll reads new values, so a short TTL is enough.
        ttl_seconds: 300,
        components: [
          {
            type: 'value',
            label: { en: 'Salt', fr: 'Sel', de: 'Salz', es: 'Sal' },
            icon: 'percent',
            device_feature: ids.feature(FEATURES.SALT_LEVEL.key),
          },
          {
            type: 'value',
            label: { en: 'Used today', fr: "Utilisé aujourd'hui", de: 'Heute', es: 'Hoy' },
            icon: 'droplet',
            device_feature: ids.feature(FEATURES.WATER_TODAY.key),
          },
          ...(items.length > 0 ? [{ type: 'status', items }] : []),
          {
            type: 'button',
            label: { en: 'Refresh data', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
            icon: 'refresh-cw',
            style: 'secondary',
            // Declared here and sent back as-is: the handler never trusts input.
            action: { key: REFRESH_ACTION, params: { serial } },
          },
        ],
      };
    },

    async action(service, { actionKey, params }) {
      logger.info(`onWidgetAction <- ${SOFTENER_STATUS_WIDGET}.${actionKey}`);
      if (actionKey === REFRESH_ACTION) {
        if (!service.softeners.has(params.serial)) {
          throw new Error('Unknown softener');
        }
        await service.poll(params.serial, { emitEvents: false, force: true });
        return {
          en: 'Data refreshed.',
          fr: 'Données actualisées.',
          de: 'Daten aktualisiert.',
          es: 'Datos actualizados.',
        };
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask the core to re-pull every widget now instead of waiting for the TTL. */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
