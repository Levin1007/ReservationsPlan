# Reservationsplan 0.1

Lokale Offline-Anwendung zur Reservation von Räumen und Geräten für eine Berufsfachschule.

## Schnellstart

Voraussetzung: Node.js und npm.

```powershell
npm install
npm run build:css
npm test
```

Danach `index.html` im Browser öffnen. Ein lokaler statischer Server ist für die Entwicklung empfohlen:

```powershell
npx serve .
```

## Anmeldung

Beim ersten Start wird das lokale Administrator-Konto angelegt:

- Benutzername: `admin`
- Passwort: `Admin123!`

Neue Konten erhalten die Rolle `user`. Nur der Administrator kann einem Konto die Eigentümerrolle zuweisen.

Hinweis: Diese Anmeldung ist nur für die lokale Demo bestimmt und bietet keine produktionsreife Sicherheit.

## Seiten

- [index.html](index.html): Anmeldung und Registrierung
- [overview.html](overview.html): Ressourcenübersicht, Monats- und Wochenkalender
- [reservation.html](reservation.html): Reservation erstellen oder bearbeiten
- [objects.html](objects.html): Objektübersicht
- [object.html](object.html): Objekt erstellen oder bearbeiten
- [users.html](users.html): Benutzerrollen und Eigentümerrechte
- [admin.html](admin.html): Auslastung je Objekt

## Implementierte Funktionen

- Monats- und Wochenkalender mit Tagesdetails
- Konfliktprüfung bei gleichen Ressourcen und Zeitfenstern
- Wöchentliche und monatliche Wiederholungen bis 52 Termine
- Objekt-, Eigentümer- und Administratorrechte
- Lokale Browser-Mitteilungen
- Synchronisierung zwischen offenen Tabs desselben Browserprofils
- JSON-Validierung beim Import

## Dokumentation

Die ausführliche Dokumentation mit Installation, Datenmodell, Rollen, Abläufen, Tests, Screenshots und Grenzen steht in [docs/DOKUMENTATION.md](docs/DOKUMENTATION.md).

## Daten und bekannte Grenzen

- Daten werden in `localStorage` gespeichert.
- Anmeldung und Rollen schützen keine Daten gegen direkte Manipulation im Browser.
- Keine geräteübergreifende Synchronisierung.
- Keine E-Mail-Benachrichtigungen oder servergesicherten Sitzungen.
- Keine Reservationen über Mitternacht.
- Keine Bearbeitung oder Stornierung der gesamten Wiederholungsserie auf einmal.
- Kein Server, keine Datenbank und kein externes CDN.
