# Dokumentation: Reservationsplan 0.2

## 1. Projektüberblick

Der Reservationsplan ist eine lokale Browser-Anwendung für die Reservation von Räumen und Geräten an der Berufsfachschule Oberwallis. Die Anwendung besteht aus statischen HTML-Seiten, JavaScript-ES-Modulen und lokal erzeugtem Tailwind-CSS. Die Daten liegen im `localStorage` des verwendeten Browserprofils.

Die Anwendung bietet Ressourcen-Suche, Verfügbarkeitsprüfung, Einzel- und Serienreservationen, Kalender, Objektverwaltung, Rollen, JSON-Sicherung, CSV-Austausch und lokale Browser-Mitteilungen.

## 2. Installation und Start

### Voraussetzungen

- Node.js und npm
- aktueller Browser mit JavaScript- und ES-Modul-Unterstützung

### Befehle

Im Projektordner ausführen:

```powershell
npm install
npm run build:css
npm test
npx serve .
```

Die von `serve` angezeigte lokale Adresse im Browser öffnen. `npm run build:css` erzeugt [dist/styles.css](../dist/styles.css) aus [src/css/input.css](../src/css/input.css). Es werden weder CDN noch Frontend-Frameworks verwendet.

Beim ersten Start werden Standardobjekte und das Administratorkonto angelegt:

| Benutzername | Kennwort | Rolle |
|---|---|---|
| `admin` | `Admin123!` | Administrator |

Das Kennwort ist für die lokale Demo bestimmt und soll nach der ersten Anmeldung geändert werden.

## 3. Projektstruktur

| Datei | Aufgabe |
|---|---|
| `index.html` | Anmeldung und Registrierung |
| `overview.html` | Ressourcen-Suche, Verfügbarkeit, Kalender und Reservationen |
| `reservation.html` | Reservation erstellen oder bearbeiten |
| `objects.html`, `object.html` | Ressourcen anzeigen und verwalten |
| `users.html` | Eigentümerrollen verwalten |
| `admin.html` | Auslastung und Datenimport/-export |
| `src/js/conflict.js` | Validierung, Rechte, Wiederholungen und Überschneidungen |
| `src/js/storage.js` | LocalStorage, Konten, JSON- und CSV-Datenoperationen |
| `src/js/ui.js` | Kalender- und Listenansichten |
| `src/js/main.js` | Seitenaufbau und Ereignissteuerung |
| `tests/conflict.test.js` | Automatisierte Tests mit dem Node.js-Test-Runner |

## 4. Anwendung bedienen

### Ressourcen suchen

Auf der Übersichtsseite lassen sich Ressourcen nach Suchbegriff oder Standort, Datum, Uhrzeit, Kategorie und Personen- beziehungsweise Stückzahl filtern. Die Karten zeigen Beschreibung, Standort, Kapazität und Ausstattung. Für das gewählte Zeitfenster wird ein Konflikt mit bestehenden Reservationen angezeigt. Die Suche ist eine Vorschau; beim Speichern prüft die Anwendung nochmals alle Termine.

Die fünf eingebauten Ressourcen erhalten beim ersten Start Beispielbeschreibungen, Standorte, Kapazitäten, Ausstattungen und lokale SVG-Bilder. Zusätzlich gibt es das Beispielobjekt «Test IPA» mit dem bereitgestellten WebP-Bild. Bereits gespeicherte Demoobjekte werden beim Laden um fehlende Angaben ergänzt; vorhandene Bilder und Angaben bleiben erhalten.

### Reservation erstellen und bearbeiten

Eine Reservation besteht aus Ressource, Datum, Start- und Endzeit. Zweck, Personen- oder Stückzahl und zusätzliche Hinweise sind optional. Eine Endzeit vor der Startzeit bezeichnet eine Reservation bis zum Folgetag. Bei neuen Reservationen können wöchentliche oder monatliche Wiederholungen mit bis zu 52 Terminen festgelegt werden.

Bei einer Serienreservation kann ein einzelner Termin oder die ganze Serie bearbeitet werden. Für Storno einzelner Termine und ganzer Serien erscheint eine Bestätigung. Eine Serie wird nur vollständig storniert, wenn die angemeldete Person alle betroffenen Reservationen verwalten darf.

### Objekte verwalten

Administratoren und Eigentümer können Ressourcen mit Name, Kategorie, Beschreibung, Standort, Kapazität, Bildangabe und Ausstattung erfassen. Administratoren können Eigentümer zuordnen. Beim Löschen zeigt die Bestätigung, wie viele verknüpfte Reservationen ebenfalls entfernt werden.

### Daten exportieren und importieren

Administratoren können auf der Auslastungsseite eine JSON-Sicherung mit Reservationen, Objekten und Benutzerdaten herunterladen. Passwort-Prüfsummen und Sitzungsschlüssel werden nie exportiert.

Beim Import werden Format, Benutzerkonten, Objekte, Ressourcenbezüge und Überschneidungen zuerst geprüft. Erst nach erfolgreicher Prüfung werden die drei Datenbestände ersetzt. Bestehende lokale Kennwörter werden anhand der Konto-ID oder des Benutzernamens übernommen. Importierte Konten ohne passendes lokales Konto werden abgelehnt; so werden keine Konten ohne Kennwort angelegt. Der JSON-Import ändert keine Sitzung.

Der bestehende CSV-Austausch betrifft nur Reservationen. Ein CSV-Import ersetzt die gespeicherten Reservationen und wird nur bei vollständig gültigen Daten übernommen.

## 5. Rollen und Rechte

| Funktion | Benutzer | Eigentümer | Administrator |
|---|:---:|:---:|:---:|
| Ressourcen und Kalender ansehen | Ja | Ja | Ja |
| Eigene Reservation erstellen, bearbeiten und stornieren | Ja | Ja | Ja |
| Reservationen auf eigenen Objekten verwalten | Nein | Ja | Ja |
| Beliebige fremde Reservation verwalten | Nein | Nein | Ja |
| Objekt erstellen | Nein | Ja | Ja |
| Zugeordnetes Objekt bearbeiten oder löschen | Nein | Ja | Ja |
| Beliebige Objekte verwalten | Nein | Nein | Ja |
| Benutzer zu Eigentümern machen | Nein | Nein | Ja |
| JSON-Datensicherung importieren oder exportieren | Nein | Nein | Ja |

Die Rechteprüfung verwendet Rolle, Benutzer-ID und Eigentümerzuordnung. Sie schützt die Oberfläche vor normalen Fehlbedienungen, ist aber keine Sicherheitsgrenze gegen lokale Manipulation.

## 6. Datenmodell und Kennwörter

Die Anwendung speichert Reservationen, Objekte, Benutzer und Mitteilungen als JSON-Werte in `localStorage`:

| Schlüssel | Inhalt |
|---|---|
| `reservationsplan.v1` | Reservationen |
| `reservationsplan.objects.v1` | Objekte und Eigentümerzuordnung |
| `reservationsplan.users.v1` | Benutzerangaben und Kennwort-Prüfsummen |
| `reservationsplan.session.v1` | ID der angemeldeten Person |
| `reservationsplan.notifications.v1` | lokale Mitteilungen |

Kennwörter werden mit PBKDF2, SHA-256, zufälligem 16-Byte-Salt und 210'000 Iterationen abgeleitet. In den Benutzerdaten stehen Iterationszahl, Salt und abgeleiteter Wert. Gleiche Kennwörter erhalten unterschiedliche Salts.

Beim Start wird das alte Standard-Administratorkennwort erkannt und auf PBKDF2 umgestellt. Bestehende Benutzer mit dem alten Prüfsummenformat werden bei ihrer nächsten erfolgreichen Anmeldung migriert. Das Kennwort selbst wird dabei nicht gespeichert.

PBKDF2 schützt Kennwortwerte besser gegen Wörterbuchangriffe als die frühere einfache Prüfsumme. Da die Anwendung lokal läuft, können lokale Dateien, Sitzungen und Rollen weiterhin über Browserwerkzeuge verändert werden.

## 7. Validierung und Wiederholungen

Vor dem Speichern und beim Import prüft die Anwendung Pflichtfelder, Datum, Uhrzeiten, Ressource und Überschneidungen. Zeitfenster, die direkt aneinander anschliessen, sind erlaubt. Bei Reservationen über Mitternacht wird das Zeitintervall auf beide betroffenen Tage verteilt.

Monatliche Wiederholungen behalten den ursprünglichen Kalendertag so weit wie möglich bei. Eine Serie ab dem 31. Januar 2024 fällt im Februar auf den 29. Februar, im März wieder auf den 31. und im April auf den 30.

## 8. Kalender und Browser-Mitteilungen

Der Kalender bietet Monats- und Wochenansicht sowie Tagesdetails. Buchungen werden farblich nach geschätzter Tagesauslastung dargestellt. Browser-Mitteilungen sind freiwillig und benötigen die Zustimmung der Person im Browser.

Änderungen können in weiteren offenen Tabs desselben Browserprofils angezeigt werden. Die Anwendung synchronisiert keine anderen Geräte oder Browserprofile.

## 9. Tests

Die Tests werden mit dem eingebauten Node.js-Test-Runner ausgeführt:

```powershell
npm test
```

Der aktuelle Bestand umfasst **21 Tests**:

| Nr. | Prüfbereich |
|---:|---|
| 1 | Überschneidung derselben Ressource erkennen |
| 2 | Direkt anschliessende Zeitfenster zulassen |
| 3 | Reservationen über Mitternacht aufteilen |
| 4 | Wöchentliche und monatliche Wiederholungen erzeugen |
| 5 | Andere Ressource und anderes Datum ohne Konflikt zulassen |
| 6 | Leere Felder, ungültige Daten und gleiche Zeiten ablehnen |
| 7 | Gültige Reservation akzeptieren |
| 8 | Speichern und erneutes Laden prüfen |
| 9 | JSON-Format prüfen und gültige Reservationen importieren |
| 10 | CSV-Werte mit Sonderzeichen exportieren und importieren |
| 11 | Ungültigen CSV-Import ohne Datenänderung ablehnen |
| 12 | Alte Demoobjekte um fehlende Angaben und Test-IPA-Beispiel ergänzen |
| 13 | Benutzerregistrierung und Admin-Anmeldung prüfen |
| 14 | Eigentümerkonto und Objektzuordnung speichern |
| 15 | JSON-Import mit sich überschneidenden Reservationen ablehnen |
| 16 | Rechte für Benutzer, Objekteigentümer und Administrator prüfen |
| 17 | Monatliche Wiederholung ab dem 31. einschliesslich Februar im Schaltjahr prüfen |
| 18 | Vollständigen JSON-Export ohne Kennwortwerte und Import mit lokalen Konten prüfen |
| 19 | Einzeltermin- und Serien-Stornoauswahl prüfen |
| 20 | PBKDF2-Salts sowie Anmeldung mit richtigem und falschem Kennwort prüfen |
| 21 | Migration des alten Standard-Administratorkennworts prüfen |

## 10. Entscheidungen und Begründungen

| Entscheid | Begründung |
|---|---|
| `localStorage` als Datenspeicher | Die Probe-IPA soll ohne Server und ohne Installation einer Datenbank lokal vorführbar sein. Der Browser bietet für den Prototyp einen einfachen Speicherzugriff. |
| Tailwind CSS lokal bauen | Der Build erzeugt eine kompakte CSS-Datei ohne CDN-Abhängigkeit. Das Projekt bleibt auch ohne externen Netzzugriff vorführbar. |
| Rollen Benutzer, Eigentümer und Administrator | Die Rollen bilden die nötigen Zuständigkeiten der Schule ab: eigene Buchungen, verwaltete Ressourcen und zentrale Administration. |
| PBKDF2 mit zufälligem Salt | Ein Salt verhindert gleiche gespeicherte Werte für gleiche Kennwörter; PBKDF2 macht massenhaftes Ausprobieren teurer als eine einfache Prüfsumme. |

## 11. Bekannte Grenzen

- `localStorage` ist an Browserprofil und Gerät gebunden; es gibt keine automatische geräteübergreifende Synchronisierung.
- Lokale Konten und Rollen können von Personen mit Zugriff auf den Browser verändert werden. PBKDF2 macht die Anwendung nicht zu einem sicheren Mehrbenutzersystem.
- JSON-Sicherungen müssen manuell erstellt und an einem geeigneten Ort aufbewahrt werden.
- Benutzerkonten lassen sich nur importieren, wenn sie bereits lokal mit Kennwort vorhanden sind; Kennwörter sind bewusst nicht Teil einer Sicherung.
- Es gibt keine E-Mail-Erinnerungen, serverseitige Autorisierung oder Sperre gegen gleichzeitige Änderungen in mehreren Browserprofilen.
- Browser-Mitteilungen hängen von Browserunterstützung und erteilter Berechtigung ab.

## 12. Vorhandene Bildschirmfotos

Die vorhandenen Bildschirmfotos bleiben unverändert. Sie zeigen frühere Oberflächenstände und sollen vor einer Abgabe von Hand aktualisiert werden; es wurden keine neuen Bildschirmfotos erzeugt.

![Anmeldung](images/07-anmeldung.png)

![Registrierung](images/08-registrierung.png)

![Übersicht](images/01-uebersicht.png)

![Objektverwaltung](images/02-objekte.png)

![Benutzerrollen](images/03-benutzerrollen.png)

![Auslastung](images/04-admin.png)

![Reservation](images/05-reservation.png)

![Objekt](images/06-objekt.png)
