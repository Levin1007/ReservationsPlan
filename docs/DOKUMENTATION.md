# Dokumentation: Reservationsplan 0.1

## 1. Übersicht

Der Reservationsplan verwaltet die zeitliche Nutzung von Räumen und Geräten an einer Berufsfachschule. Die Anwendung ist als lokaler Browser-Prototyp umgesetzt und benötigt für die Nutzung kein Backend.

Die wichtigsten Funktionen sind:

- Anmeldung und Registrierung
- Reservationen erstellen, bearbeiten und stornieren
- Wöchentliche und monatliche Wiederholungen
- Monats- und Wochenkalender
- Objekt- und Eigentümerverwaltung
- Auslastungsübersicht für den Administrator
- Lokale Browser-Meldungen und Synchronisierung zwischen offenen Tabs

Die Daten bleiben im Browserprofil. Sie werden nicht automatisch auf andere Geräte oder Browser übertragen.

## 2. Start und Installation

### Voraussetzungen

- Node.js
- npm
- Ein aktueller Browser mit Unterstützung für ES-Module
- JavaScript im Browser aktiviert

### Installation und Build

Im Projektordner ausführen:

```powershell
npm install
npm run build:css
npm test
```

`npm run build:css` erzeugt [dist/styles.css](../dist/styles.css) aus [src/css/input.css](../src/css/input.css). Die HTML-Seiten verwenden dieses Stylesheet.

Zum Starten kann `index.html` direkt im Browser geöffnet oder über einen lokalen statischen Server ausgeliefert werden:

```powershell
npx serve .
```

Ein lokaler Server ist für die Entwicklung empfohlen, da ES-Module je nach Browser beim direkten Öffnen per `file://` eingeschränkt sein können.

Beim ersten Start werden die Standardobjekte und das Administrator-Konto angelegt:

| Benutzername | Passwort | Rolle |
|---|---|---|
| `admin` | `Admin123!` | Administrator |

Das Standardpasswort ist nur für die lokale Demo bestimmt.

## 3. Projektstruktur

```text
index.html          Anmeldung und Registrierung
overview.html       Übersicht, Kalender und Reservationen
reservation.html    Reservation erstellen oder bearbeiten
objects.html        Objektübersicht
object.html         Objekt erstellen oder bearbeiten
users.html          Benutzer- und Eigentümerverwaltung
admin.html          Auslastungsstatistik

src/js/conflict.js  Eingabe- und Konfliktprüfung
src/js/storage.js   LocalStorage, Konten und Datenoperationen
src/js/ui.js        Monats-, Wochen- und Detaildarstellung
src/js/main.js      Seitendialoge und Ereignissteuerung
src/css/input.css   Tailwind-Einstieg und Komponenten

tests/conflict.test.js
 docs/DOKUMENTATION.md
 docs/images/
```

## 4. Anwendung bedienen

### Anmeldung und Registrierung

Über [index.html](../index.html) meldet sich ein Benutzer an oder registriert ein neues Konto. Neue Konten erhalten stets die Rolle `user` und werden nicht beim Registrieren zu Eigentümern.

### Übersicht

Die [Übersichtsseite](../overview.html) enthält:

- die Belegungsliste für den aktuellen Tag
- einen Monats- oder Wochenkalender
- einen Objektfilter
- die detaillierte Buchungsliste eines ausgewählten Tages
- Bearbeiten- und Stornieraktionen abhängig von den Rechten

### Reservation erfassen

Die [Reservationsseite](../reservation.html) erfordert:

- ein Objekt
- ein Datum
- eine Startzeit
- eine Endzeit

Für eine neue Reservation können zusätzlich Wiederholungen gewählt werden:

- wöchentlich
- monatlich
- Anzahl bis maximal 52 Terminen

Beim monatlichen Wiederholen wird der ursprüngliche Kalendertag möglichst beibehalten. Für den 31. entstehen dadurch zum Beispiel `31.01.`, `28.02.`, `31.03.`.

Bestehende Reservationen werden einzeln bearbeitet. Die Wiederholungsfelder sind beim Bearbeiten ausgeblendet.

### Objektverwaltung

Administratoren und Eigentümer können Objekte verwalten. Ein Objekt besteht aus einem Namen und optional einer Eigentümer-ID.

Ein Eigentümer darf in der lokalen Rechteprüfung nur Objekte verwalten und Reservationen fremder Nutzer auf seinen Objekten bearbeiten oder stornieren. Die Zuordnung erfolgt über `ownerId`.

### Benutzerverwaltung

In [users.html](../users.html) kann der Administrator einem Benutzer die Eigentümerrolle zuweisen oder entziehen. Das Ändern von Administratorrollen wird durch die Benutzeroberfläche nicht angeboten.

### Auslastung

In [admin.html](../admin.html) werden Reservationenanzahl und gebuchte Stunden je Objekt angezeigt. Die Werte werden aus den gespeicherten Reservationen berechnet.

## 5. Rollen und Rechte

| Funktion | Benutzer | Eigentümer | Administrator |
|---|:---:|:---:|:---:|
| Übersicht und Kalender öffnen | Ja | Ja | Ja |
| Eigene Reservation erstellen | Ja | Ja | Ja |
| Eigene Reservation bearbeiten/stornieren | Ja | Ja | Ja |
| Fremde Reservation auf eigenen Objekten verwalten | Nein | Ja | Ja |
| Beliebige fremde Reservation verwalten | Nein | Nein | Ja |
| Objekt erstellen | Nein | Ja | Ja |
| Zugeordnetes Objekt bearbeiten/löschen | Nein | Ja | Ja |
| Beliebiges Objekt verwalten | Nein | Nein | Ja |
| Benutzer zu Eigentümern machen | Nein | Nein | Ja |
| Auslastung aller Objekte sehen | Nein | Eigene Objekte | Ja |

Die Rechte werden im Browser anhand von `role`, `isOwner` und `ownerId` geprüft. Diese Prüfung ersetzt keine serverseitige Autorisierung.

## 6. Datenmodell

Alle Hauptdaten werden als JSON in `localStorage` gespeichert. Die verwendeten Schlüssel sind:

| Schlüssel | Inhalt |
|---|---|
| `reservationsplan.users.v1` | Benutzer und Passwort-Prüfsummen |
| `reservationsplan.session.v1` | Benutzer-ID der aktiven Sitzung |
| `reservationsplan.objects.v1` | Objekte und Eigentümerzuordnung |
| `reservationsplan.v1` | Reservationen |
| `reservationsplan.notifications.v1` | Lokale Benachrichtigungen |

### Reservation

```json
{
  "id": "uuid",
  "seriesId": null,
  "resource": "Beamer",
  "date": "2026-12-07",
  "start": "10:00",
  "end": "12:00",
  "ownerId": "benutzer-id",
  "name": "Anzeigename"
}
```

Wiederkehrende Termine erhalten dieselbe `seriesId`, aber eigene IDs und Daten. Eine Bearbeitung betrifft derzeit nur den ausgewählten Termin.

### Benutzer

```json
{
  "id": "uuid",
  "username": "benutzer",
  "displayName": "Fiktiver Benutzer",
  "role": "user",
  "isOwner": false,
  "passwordHash": "lokale-pruefsumme"
}
```

### Objekt

```json
{
  "id": "uuid",
  "name": "Beamer",
  "ownerId": null
}
```

## 7. Validierung und Konfliktprüfung

Vor dem Speichern werden Formularwerte auf Vollständigkeit, gültiges Datum und Uhrzeit sowie die Endzeit geprüft:

- alle Pflichtfelder müssen ausgefüllt sein
- das Datum muss gültig und im Format `JJJJ-MM-TT` sein
- Start und Ende müssen gültige 24-Stunden-Zeiten sein
- die Endzeit muss nach der Startzeit liegen
- das Objekt muss existieren

Eine Überschneidung liegt vor, wenn Ressource und Datum gleich sind und sich zwei Zeitfenster schneiden:

```text
Bestehend: 10:00–12:00
Neu:       12:00–13:00  → gültig
Neu:       11:30–12:30  → Konflikt
```

Beim Bearbeiten wird die bestehende Reservation selbst aus der Konfliktprüfung ausgeschlossen. Für wiederkehrende Reservationen werden alle Termine einzeln geprüft, bevor die Serie gespeichert wird.

## 8. Ablauflogik

```mermaid
flowchart LR
  A[Seite laden] --> B{Angemeldet?}
  B -- Nein --> C[Anmeldung oder Registrierung]
  C --> D[Sitzung in localStorage]
  D --> E[Übersicht]
  B -- Ja --> E
  E --> F[Reservation erfassen oder bearbeiten]
  F --> G[Feldprüfung]
  G -- Ungültig --> H[Fehlermeldung]
  G -- Gültig --> I[Konfliktprüfung der Termine]
  I -- Überschneidung --> H
  I -- Frei --> J[localStorage speichern]
  J --> K[Tabs synchronisieren]
  K --> E
```

## 9. Kalender und Synchronisierung

### Kalenderansicht

Die Monatsansicht zeigt jeden Tag als eine Zelle mit geschätzter Belegung:

- grün: keine Reservation
- gelb: weniger als acht gebuchte Stunden
- rot: acht oder mehr gebuchte Stunden

Die Wochenansicht zeigt den Montag bis Sonntag der ausgewählten Woche. Ein Klick auf einen Tag öffnet darunter die Reservationen des Datums.

### Browser-Meldungen

Die Anwendung kann über die Notification API eine Meldung nach dem Erstellen einer Reservation anzeigen. Die Berechtigung muss zuerst durch den Nutzer erteilt werden.

### Synchronisierung in offenen Tabs

Reservierungen werden beim Speichern über `BroadcastChannel` sowie bei passenden Browserereignissen über Storage-Events an andere offene Tabs desselben Browserprofils gemeldet. Das aktualisiert die Darstellung lokal.

## 10. Bildübersicht

### Anmeldung

![Anmeldung](images/07-anmeldung.png)

### Registrierung

![Registrierung](images/08-registrierung.png)

### Übersicht und Kalender

![Übersichtsseite](images/01-uebersicht.png)

### Objektverwaltung

![Objektverwaltung](images/02-objekte.png)

### Benutzerrollen

![Benutzerrollen](images/03-benutzerrollen.png)

### Auslastung

![Auslastung](images/04-admin.png)

### Reservation erfassen oder bearbeiten

![Reservation](images/05-reservation.png)

### Objekt erfassen oder bearbeiten

![Objekt](images/06-objekt.png)

## 11. Tests

Der Test-Runner verwendet den eingebauten Node.js-Runner:

```powershell
npm test
```

Die Tests prüfen unter anderem:

- Überschneidungen und angrenzende Zeitfenster
- Eingabevalidierung
- wöchentliche und monatliche Wiederholungen
- Speichern und Laden
- JSON-Import und Importabweisung
- Anmeldung und Rollen
- Eigentümer- und Objektzuordnung

## 12. Datenschutz und Sicherheitsgrenzen

Die Anwendung speichert Konten und Reservationen unverschlüsselt in `localStorage`:

- Passwörter werden nicht sicher gehasht. `hashPassword()` erzeugt eine lokale, unsalzte Prüfsumme.
- `localStorage` ist über Browserwerkzeuge und JavaScript lesbar.
- Eine Anmeldung kann durch eine Person mit Zugriff auf den Browser umgangen oder manipuliert werden.
- Es gibt keine serverseitige Sitzung, Autorisierung oder Konfliktverriegelung.
- Daten sind nicht auf mehrere Geräte oder Browser übertragen.
- Keine personenbezogenen Daten in der öffentlichen oder gemeinsamen Demo verwenden.

Für den produktiven Schulbetrieb ist zwingend eine serverseitige Lösung mit einer Datenbank, sicheren Passworthashes, Login-Sitzungen und API-Autorisierung erforderlich.

## 13. Bekannte Grenzen

- keine Reservation über Mitternacht
- keine Benutzerkontenverwaltung ausser Eigentümerstatus
- keine ganze Serie auf einmal bearbeiten oder stornieren
- keine E-Mail-Benachrichtigungen
- keine geräteübergreifende Synchronisierung
- keine Datenverschlüsselung
- keine gleichzeitige Konfliktverriegelung zwischen mehreren Geräten
- Datenverlust möglich bei Löschen des Browserprofils
- keine automatische Sicherung

## 14. Erweiterungsmöglichkeiten

### Kurzfristig

- einzelne Serien bearbeiten oder als Gesamtserie stornieren
- Such- und Filterfunktionen
- Pagination bei vielen Reservationen
- Bestätigungsdialoge vor Löschaktionen
- Export und Import über die Benutzeroberfläche

### Mittelfristig

- Server-API und Datenbank
- sichere Registrierung, Sessions und Passworthashes
- geräteübergreifende Synchronisierung
- E-Mail- oder Push-Benachrichtigungen
- Freigabewarteschlangen und Genehmigungen
- erweiterte Rollen- und Benutzerverwaltung

### Langfristig

- mehrere Standorte oder Abteilungen
- Kalenderabgleich mit Microsoft 365 oder Google Calendar
- QR-Codes für Geräte
- Offline-Synchronisierung mit Konfliktlösung
- Audit-Log für Änderungen
- Schulauthentisierung über LDAP, Entra ID oder einen anderen Identitätsdienst

## 12. Bekannte Grenzen

- Keine Mehrgeräte-Synchronisierung oder Synchronisation zwischen Browserprofilen
- Keine echte Passwortsicherheit
- Keine serverseitige Sperrung von Doppelbuchungen
- Keine Rechtekontrolle gegen manipulierte Browserdaten
- Keine automatisierte Zeitüberschreitung über Mitternacht
- Keine echten Email-, Push- oder SMS-Mitteilungen
