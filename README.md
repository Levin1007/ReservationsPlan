# Reservationsplan 0.2

Lokale Browser-Anwendung zur Reservation von Räumen und Geräten an der Berufsfachschule Oberwallis. Die Daten werden im `localStorage` des verwendeten Browsers gespeichert.

## Schnellstart

Voraussetzungen: Node.js, npm und ein aktueller Browser.

```powershell
npm install
npm run build:css
npm test
npx serve .
```

Anschliessend die von `serve` angezeigte lokale Adresse öffnen. Tailwind CSS wird lokal gebaut; die Anwendung verwendet weder CDN noch zusätzliche Frontend-Frameworks.

## Funktionen

- Ressourcen nach Begriff, Standort, Datum, Zeit, Kategorie und Kapazität suchen
- Verfügbarkeit prüfen und Reservationen mit Konfliktprüfung erstellen oder bearbeiten
- Einzeltermine und Serien verwalten, einschliesslich Serienstorno mit Rollenprüfung
- Monats- und Wochenkalender sowie Auslastung einsehen
- Räume und Geräte mit Beschreibung, Standort, Kapazität und Ausstattung verwalten
- Demoobjekte mit Beispielbildern und vollständigen Angaben beim ersten Start ergänzen
- JSON-Sicherung von Reservationen, Objekten und Benutzern exportieren und importieren
- CSV-Export und -Import von Reservationen
- Konten mit Benutzer-, Eigentümer- und Administratorrolle verwalten
- Kennwörter mit PBKDF2 und zufälligem Salt speichern

## Daten sichern und importieren

Administratoren finden JSON-Export und -Import auf der Auslastungsseite. Der Export enthält keine Kennwort-Prüfsummen. Beim Import müssen die exportierten Benutzerkonten bereits lokal vorhanden sein; die zugehörigen lokalen Kennwörter bleiben erhalten. Der Import prüft Format, Ressourcen und Reservationen auf Überschneidungen, bevor Daten ersetzt werden.

## Anmeldung

Beim ersten Start wird ein Administrator-Konto erstellt:

| Benutzername | Kennwort | Rolle |
|---|---|---|
| `admin` | `Admin123!` | Administrator |

Das Kennwort nach der ersten Anmeldung ändern beziehungsweise nicht für echte persönliche Konten wiederverwenden.

## Dokumentation

Die vollständige Beschreibung von Bedienung, Datenmodell, Rollen, Tests, Screenshots und Grenzen steht in [docs/DOKUMENTATION.md](docs/DOKUMENTATION.md).

## Bekannte Grenzen

- Daten gelten nur im lokalen Browserprofil und werden nicht automatisch auf andere Geräte übertragen.
- Konten und Rollen in `localStorage` bieten keine serverseitige Sicherheit; Browserwerkzeuge und JavaScript können lokale Daten verändern.
- Es gibt keine automatischen E-Mail-Erinnerungen und keine geräteübergreifende Konfliktsperre.
- Ein Browserprofil kann gelöscht oder beschädigt werden; regelmässige JSON-Sicherungen sind nötig.
- Kennwort-Hashes schützen die lokale Anmeldung, verschlüsseln aber weder `localStorage` noch die restlichen Daten.
