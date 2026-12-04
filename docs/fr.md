# EcoWater

Adoucisseurs d'eau EcoWater connectés : niveau de sel, consommation d'eau, régénération.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **EcoWater** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et renseignez :

- **E-mail** et **mot de passe du compte EcoWater** : ceux de l'application mobile EcoWater.
- **Région du compte** : Europe, ou États-Unis / Canada, selon l'endroit où le compte a été créé.
- **Alerte sel bas (%)** : le niveau auquel part le déclencheur « Niveau de sel bas » (20 % par défaut).
- **Intervalle de rafraîchissement (s)** : fréquence de lecture des adoucisseurs (600 s par défaut, 300 s minimum).

Enregistrez, puis utilisez **Tester la connexion EcoWater** pour vérifier le compte : le message indique le nombre d'adoucisseurs trouvés.

L'adoucisseur ne communique qu'avec le cloud EcoWater, il n'y a pas de connexion locale : Gladys a besoin d'Internet et l'intégration ne fonctionne pas hors ligne.

## Utilisation

Chaque adoucisseur du compte est un appareil, à ajouter depuis l'onglet de découverte. Ses fonctionnalités :

- niveau de sel (%), jours avant rupture de sel, type de sel ;
- eau traitée disponible, eau utilisée aujourd'hui, consommation moyenne par jour (litres), débit (m³/h) ;
- jours depuis la dernière régénération, état de la régénération (aucune, programmée, en cours), régénération activée.

Les compteurs de roche retirée de l'intégration Home Assistant ne sont pas exposés : Gladys n'a pas d'unité de masse.

## Scènes et tableaux de bord

Déclencheurs de scène (filtrables sur un adoucisseur) :

- **Niveau de sel bas** : le niveau est descendu au pourcentage d'alerte. Variables : `salt_level`, `days_left`, `threshold`.
- **Régénération démarrée** et **Régénération terminée**. Variables : `salt_level`, `days_left`.

Action de scène : **Actualiser les données de l'adoucisseur** demande à l'adoucisseur de remonter des données fraîches (environ 30 secondes) et renvoie `salt_level`, `water_used_today` et `regeneration_in_progress`.

Widget de tableau de bord : **Adoucisseur** affiche le niveau de sel, l'eau utilisée aujourd'hui, l'état de la régénération et les jours de sel restants, avec un bouton pour actualiser. Choisissez l'adoucisseur dans les réglages du widget (le premier par défaut).

## Aide

Une question, un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-ecowater/issues).

Cette intégration s'inspire de l'[intégration Home Assistant EcoWater](https://github.com/barleybobs/homeassistant-ecowater-softener) et utilise la même API cloud non officielle.
