# Reservationsplan 0.1

Lokale Buchungsanwendung für Räume und Geräte einer Berufsfachschule.

## Schnellstart

Voraussetzung: Python 3.10 oder neuer, Node.js und npm.

```powershell
npm install
npm run build:css
npm start
```

Die Anwendung ist unter `http://127.0.0.1:8000` erreichbar. Nicht `index.html` direkt öffnen: Datenbank und Bild-Uploads benötigen den Server.

## Datenspeicherung

- Datensätze werden in `instance/reservationsplan.sqlite3` gespeichert.
- Objektbilder liegen als Dateien in `instance/uploads/`. JPG, PNG, WebP und GIF bis 8 MB sind erlaubt.
- Beim ersten Start importiert die App vorhandene Browserdaten dieses Browser-Ursprungs. Danach lädt sie die Daten vom Server.
- Für Backups die Datenbankdatei und den Upload-Ordner gemeinsam sichern.
- Standardmäßig ist der Server nur unter `127.0.0.1` erreichbar. Für gemeinsam genutzte Installationen braucht es eine abgesicherte Serverbereitstellung; diese lokale API ist nicht für das offene Internet gedacht.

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
- Serien einzeln oder als Ganzes bearbeiten und stornieren
- Reservationen über Mitternacht mit korrekter Tagesaufteilung
- Objekt-, Eigentümer- und Administratorrechte
- Lokale Browser-Mitteilungen
- Synchronisierung zwischen offenen Tabs desselben Browserprofils
- CSV-Export aller Reservationsfelder
- Admin-CSV-Import mit vollständiger Prüfung vor dem Speichern

## Dokumentation

Die ausführliche Dokumentation mit Installation, Datenmodell, Rollen, Abläufen, Tests, Screenshots und Grenzen steht in [docs/DOKUMENTATION.md](docs/DOKUMENTATION.md).

## Daten und bekannte Grenzen

- Daten werden in `localStorage` gespeichert.
- Anmeldung und Rollen schützen keine Daten gegen direkte Manipulation im Browser.
- Keine geräteübergreifende Synchronisierung.
- Keine E-Mail-Benachrichtigungen oder servergesicherten Sitzungen.
- CSV-Import ersetzt alle gespeicherten Reservationen und ist nur für Admins verfügbar.
- Kein Server, keine Datenbank und kein externes CDN.
