# Reservationsplan 0.1

Eine lokale Reservation-App für Sitzungszimmer und Geräte. Die Anwendung benötigt zur Laufzeit weder Server noch Internet.

## Start

1. Node.js installieren.
2. Im Projektordner `npm install` ausführen.
3. Mit `npm run build:css` die lokale Tailwind-CSS-Datei erstellen.
4. `index.html` im Browser öffnen. Ein Anwendungsserver und eine Internetverbindung sind nicht nötig.

## Tests

`npm test` führt die Tests mit dem eingebauten Node.js-Test-Runner aus (`node --test`).

## Anmeldung

Beim ersten Start wird ein lokales Admin-Konto angelegt:

- Benutzername: `admin`
- Passwort: `Admin123!`

Neue Konten werden immer als Benutzer erstellt. Benutzer können nur eigene Reservationen stornieren; der Admin darf alle Einträge stornieren und sieht in der Reservierungsliste die Namen.

## Daten und Einschränkungen

- Reservationen und Konten werden im Browser in `localStorage` gespeichert und bleiben auf demselben Browserprofil und Gerät erhalten.
- JSON-Export und -Import dienen der manuellen Sicherung und Übertragung. Beim Import werden Version, Felder und zeitliche Konflikte geprüft.
- Die Anmeldung ist eine lokale Browser-Simulation und keine serverseitige Zugriffskontrolle. Konten und Hashes können technisch nicht vor Zugriffen durch dieselbe Person geschützt werden.
- Es gibt keine Synchronisierung zwischen Geräten oder Benutzenden, keine Datenbank, keine Reservationen über Mitternacht und keine serverseitige Sicherung.
- Die Oberfläche verwendet ausschliesslich lokale Dateien. Der Anwendung werden keine Daten vorgeladen; Reservierungen bleiben nur im lokalen Browser gespeichert.