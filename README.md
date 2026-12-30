# Belagfinder Tischtennis

Website mit Fragebogen, Vergleich, Register aller von der ITTF zugelassenen Beläge und Bewertungen von angemeldeten Spielern.

## Aufbau

- `public/`: die Seite. `motor.js` rechnet die Empfehlung, `metriken.js` legt Metriken und Bewertungsbogen fest und gilt auch auf dem Server, `konto.js` macht Anmeldung und Bewertung.
- `netlify/functions/api.mts`: Register, Durchschnitte, Konto, Bewertungen unter `/api/...`
- `netlify/functions/register-abgleich.mts`: sucht am 5. jedes Monats nach einer neuen Zulassungsliste (PDF des DTTB, freier Abgleich auf GitHub) und trägt Änderungen ein. Weicht eine Liste zu stark ab, ändert er nichts und schreibt den Grund in die Tabelle `abgleiche`.
- `netlify/functions/identity.mts`: löscht die Bewertungen, wenn ein Konto im Dashboard gelöscht wird.
- `netlify/database/migrations/`: Tabellen und Startbestand. Angewendete Dateien nie ändern, sondern eine neue anlegen.

## Regeln der Seite

- Bewerten darf nur, wer seine Mail-Adresse bestätigt hat. Je Konto und Belag zählt eine Bewertung.
- Ohne Schalter erscheinen nur Beläge mit mehr als 5 Bewertungen (`GENUG` in `metriken.js`).
- Vorschläge gibt es ab 5 solchen Belägen (`MIN_AUSWAHL` in `motor.js`), vorher zeigt die Seite das Wunschprofil in Worten.
- Startwerte lädt man unter „Infos“ aus einer JSON-Datei. Sie bleiben im eigenen Browser und werden mit den Bewertungen der Mitglieder verrechnet (`daten.js`).
- Werte von revspin.net oder rubbermetrics dürfen hier nicht hinein, beide verbieten die Weiterveröffentlichung.

## Prüfen

```
npm install
npm test               Schnittstellen und Registerabgleich
npm run pruefen        Typen
npm run build && npm run vorschau        Testserver auf http://localhost:8787
npm run vorschau 8788 beispiel           dasselbe mit frei erfundenen Bewertungen
```

Der Testserver ersetzt den Anmeldedienst von Netlify. Bestätigungsmails verschickt er nicht, ihre Links stehen unter `/__mails`.

## Vor dem öffentlichen Start

1. Netlify: Identity einschalten, Registrierung „Open“, automatische Bestätigung aus lassen.
2. `public/impressum.html` und `public/datenschutz.html`: die markierten Lücken füllen.
3. `netlify.toml`: die Zeile `X-Robots-Tag` entfernen, wenn Suchmaschinen die Seite finden sollen.
4. Netlify: das Projekt auf öffentlich stellen.
5. Netlify, Functions: `register-abgleich` einmal mit „Run now“ starten und das Protokoll ansehen.
