# EcoWater

Vernetzte EcoWater-Wasserenthärter: Salzstand, Wasserverbrauch, Regeneration.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **EcoWater** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** und tragen Sie ein:

- **E-Mail** und **Passwort des EcoWater-Kontos**: die der EcoWater-App.
- **Region des Kontos**: Europa oder USA / Kanada, je nachdem, wo das Konto angelegt wurde.
- **Warnung Salz niedrig (%)**: der Wert, bei dem der Auslöser „Salzstand niedrig“ ausgelöst wird (standardmäßig 20 %).
- **Aktualisierungsintervall (s)**: wie oft die Enthärter ausgelesen werden (standardmäßig 600 s, mindestens 300 s).

Speichern Sie und prüfen Sie das Konto mit **EcoWater-Verbindung testen**: Die Meldung nennt die Zahl der gefundenen Enthärter.

Der Enthärter spricht nur mit der EcoWater-Cloud, es gibt keine lokale Verbindung: Gladys braucht Internet, die Integration funktioniert nicht offline.

## Verwendung

Jeder Enthärter des Kontos ist ein Gerät, das im Reiter „Entdeckung“ hinzugefügt wird. Seine Funktionen:

- Salzstand (%), Tage bis das Salz aufgebraucht ist, Salzart;
- verfügbares behandeltes Wasser, Wasserverbrauch heute, durchschnittlicher Tagesverbrauch (Liter), Durchfluss (m³/h);
- Tage seit der letzten Regeneration, Regenerationsstatus (keine, geplant, läuft), Regeneration aktiviert.

Die Zähler für entfernten Kalk der Home-Assistant-Integration werden nicht bereitgestellt: Gladys kennt keine Masseneinheit.

## Szenen und Dashboards

Szenen-Auslöser (auf einen Enthärter filterbar):

- **Salzstand niedrig**: Der Stand ist auf den Warnwert gefallen. Variablen: `salt_level`, `days_left`, `threshold`.
- **Regeneration gestartet** und **Regeneration beendet**. Variablen: `salt_level`, `days_left`.

Szenen-Aktion: **Enthärterdaten aktualisieren** fordert den Enthärter auf, frische Daten zu melden (ca. 30 Sekunden), und liefert `salt_level`, `water_used_today` und `regeneration_in_progress`.

Dashboard-Widget: **Wasserenthärter** zeigt Salzstand, heutigen Wasserverbrauch, Regenerationsstatus und verbleibende Salztage, mit einer Schaltfläche zum Aktualisieren. Den Enthärter wählen Sie in den Widget-Einstellungen (standardmäßig den ersten).

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-ecowater/issues).

Diese Integration basiert auf der [Home-Assistant-Integration für EcoWater](https://github.com/barleybobs/homeassistant-ecowater-softener) und nutzt dieselbe inoffizielle Cloud-API.
