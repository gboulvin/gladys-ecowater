// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration.
//
// SDK wiring only: it instantiates the SDK, registers the handlers BEFORE
// connect(), then connects and publishes the softeners of the EcoWater
// account. The work lives in src/.
//
// The SDK reads GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN and
// GLADYS_INTEGRATION_SELECTOR from the environment by itself.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { SoftenerService } from './src/devices/index.js';
import { ACTIONS } from './src/actions.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = new SoftenerService(gladys);
service.configure(normalizeConfig());

// Find the softeners, publish them, then read them once.
async function publishSofteners() {
  if (!service.configured) {
    await gladys.setConnectionStatus(false, {
      en: 'Enter your EcoWater email and password in the configuration.',
      fr: 'Saisissez votre e-mail et votre mot de passe EcoWater dans la configuration.',
      de: 'Geben Sie Ihre EcoWater-E-Mail und Ihr Passwort in der Konfiguration ein.',
      es: 'Introduzca su correo y contraseña de EcoWater en la configuración.',
    });
    return;
  }
  await gladys.publishDiscoveredDevices(await service.discover());
  await gladys.setConnectionStatus(true);
  await service.pollAll();
  refreshWidgets(gladys);
}

// Report a failure under the connection status instead of crashing.
async function safePublish() {
  try {
    await publishSofteners();
  } catch (err) {
    logger.error('EcoWater initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Could not reach the EcoWater cloud: check your account and the logs.',
        fr: 'Impossible de joindre le cloud EcoWater : vérifiez votre compte et les logs.',
        de: 'EcoWater-Cloud nicht erreichbar: Prüfen Sie Ihr Konto und die Logs.',
        es: 'No se pudo contactar con la nube de EcoWater: revise su cuenta y los registros.',
      })
      .catch(() => {});
  }
}

// --- Discovery: Gladys asks for the list of devices ---------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the softeners');
  await gladys.publishDiscoveredDevices(await service.discover());
});

// --- Polling: Gladys asks to refresh a device (at most once a minute) ---------
gladys.onPoll(async (device) => {
  if (!(await service.onPoll(device))) {
    logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
  }
});

// --- Manifest actions: buttons of the Configuration screen --------------------
for (const [actionKey, handler] of Object.entries(ACTIONS)) {
  gladys.onAction(actionKey, (fields) => handler(service, { fields }));
}

// --- Scene actions ------------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(service, { fields }));
}

// --- Dashboard widgets --------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(service, request));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(service, { actionKey, params, settings }),
    );
  }
}

// --- Configuration updated by the user ----------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  service.configure(normalizeConfig(newConfig));
  await safePublish();
});

// --- Connection lifecycle -----------------------------------------------------
gladys.on('connected', async () => {
  try {
    service.configure(normalizeConfig(await gladys.getConfig()));
  } catch (err) {
    logger.error('Reading the configuration failed', err);
  }
  await safePublish();
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the EcoWater integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
