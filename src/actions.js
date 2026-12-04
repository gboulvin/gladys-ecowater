// -----------------------------------------------------------------------------
// Manifest actions (buttons of the Configuration screen), keyed by the action
// `key`. The resolved message (multi-language object) is displayed under the
// button; a thrown error is displayed too.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'actions' });

export const ACTIONS = {
  // Sign in to the EcoWater cloud with the saved account and count the softeners.
  async test_connection(service) {
    logger.info('Action test_connection');
    if (!service.configured) {
      return {
        en: 'Enter and save your EcoWater email and password first.',
        fr: "Saisissez et enregistrez d'abord votre e-mail et votre mot de passe EcoWater.",
        de: 'Geben Sie zuerst Ihre EcoWater-E-Mail und Ihr Passwort ein und speichern Sie.',
        es: 'Introduzca y guarde primero su correo y contraseña de EcoWater.',
      };
    }
    // A fresh sign-in, so the test reflects the credentials as saved.
    service.configure(service.config);
    const softeners = await service.client.listSofteners();
    return {
      en: `Connected: ${softeners.length} softener(s) found.`,
      fr: `Connecté : ${softeners.length} adoucisseur(s) trouvé(s).`,
      de: `Verbunden: ${softeners.length} Enthärter gefunden.`,
      es: `Conectado: ${softeners.length} descalcificador(es) encontrado(s).`,
    };
  },
};
