# Belagfinder Tischtennis

Website mit Fragebogen, Vergleich, Register aller von der ITTF zugelassenen Beläge und Bewertungen von angemeldeten Spielern.

## Aufbau

- `public/`: die Seite. `motor.js` rechnet die Empfehlung, `metriken.js` legt Metriken und Bewertungsbogen fest und gilt auch auf dem Server, `werte.js` fügt Register, Startwerte und Bewertungen zusammen, `konto.js` macht Anmeldung, Bewertung und Rückmeldung, `tests.js` merkt sich Beläge im Test, `schlaeger.js` ist die WebGL-Bühne mit dem Belagwechsel, `probe.js` klebt den gewählten Belag darauf.
- `netlify/functions/api.mts`: Register, Durchschnitte, Konto, Bewertungen unter `/api/...`
- `netlify/functions/register-abgleich.mts`: sucht am 5. jedes Monats nach einer neuen Zulassungsliste (PDF des DTTB, freier Abgleich auf GitHub) und trägt Änderungen ein. Weicht eine Liste zu stark ab, ändert er nichts und schreibt den Grund in die Tabelle `abgleiche`.
- `netlify/functions/gewichte-anpassen.mts`: stellt jeden Montag die Gewichte aus den Rückmeldungen nach, die Rechnung steht in `netlify/lib/lernen.mts`.
- `netlify/functions/identity.mts`: löscht Bewertungen und Rückmeldungen, wenn ein Konto im Dashboard gelöscht wird.
- `netlify/database/migrations/`: Tabellen und Startbestand. Angewendete Dateien nie ändern, sondern eine neue anlegen.

## Regeln der Seite

- Bewerten darf nur, wer seine Mail-Adresse bestätigt hat. Je Konto und Belag zählt eine Bewertung.
- Ohne Schalter erscheinen nur Beläge mit mehr als 5 Bewertungen (`GENUG` in `metriken.js`).
- Vorschläge gibt es ab 5 solchen Belägen (`MIN_AUSWAHL` in `motor.js`), vorher zeigt die Seite das Wunschprofil in Worten.
- Die Formel steht in `motor.js`: Wirkungen je Antwort in `FRAGEN`, Startwerte in `START`, Grundgewichte in `GEWICHT`, alles übrige in `STELL`. `rechenweg()` liefert jeden Schritt, daraus macht die Seite die Anzeige unter dem Vorschlag. Beim Ändern die Reihenfolge der Antworten lassen, gespeichert ist ihre Nummer.
- Rückmeldungen nach dem Testen ändern nie die Formel, nur Faktoren auf die Wichtigkeit und Startwerte: ab 30 Rückmeldungen, je Runde höchstens ein Zehntel, und Faktoren nur, wenn sie auch ausgelassene Rückmeldungen besser treffen. Jede Fassung bleibt in der Tabelle `gewichte` stehen. Löscht man dort alle Zeilen, gelten wieder die Werte von Hand.
- Startwerte sind die Grundlage, auf der die Bewertungen der Mitglieder aufbauen (`werte.js`). Sie stehen gepackt in der Umgebungsvariable `STARTWERTE` bei Netlify, nie im Code. `node startwerte.mjs datei.json` packt eine Datei.
- Startwerte dürfen nicht veröffentlicht werden. `/api/basis` gibt sie nur aus, solange die ganze Seite hinter der Anmeldung bei Netlify liegt. Wird die Seite öffentlich, bleibt die Liste von selbst leer.
- Werte von revspin.net oder rubbermetrics dürfen hier nicht hinein, beide verbieten die Weiterveröffentlichung.

## Gestaltung

- Die Seite ist ein Tisch von oben: Boden, weiße Linie, Tischfläche. Kopfzeile und Rand sind Ausschnitte desselben Fotos, gerechnet in Einheiten des Bildes (`--e` in `stil.css`).
- Rot ist Vorhand, Schwarz ist Rückhand, auch auf dem Schläger. Eine Schrift: Libre Franklin.
- Bilder und Lizenzen stehen in `public/lizenzen.txt`. Markennamen auf dem fotografierten Schläger sind entfernt, damit kein Hersteller bevorzugt wirkt.

## Prüfen

```
npm install
npm test               Formel, Lernen, Schnittstellen und Registerabgleich
npm run pruefen        Typen
npm run build && npm run vorschau        Testserver auf http://localhost:8787
npm run vorschau 8788 beispiel           dasselbe mit frei erfundenen Bewertungen
npm run vorschau 8788 startwerte=datei.json   dasselbe mit Startwerten
```

Der Testserver ersetzt den Anmeldedienst von Netlify. Bestätigungsmails verschickt er nicht, ihre Links stehen unter `/__mails`.

## Vor dem öffentlichen Start

1. Netlify: Identity einschalten, Registrierung „Open“, automatische Bestätigung aus lassen.
2. `public/impressum.html` und `public/datenschutz.html`: die markierten Lücken füllen.
3. `netlify.toml`: die Zeile `X-Robots-Tag` entfernen, wenn Suchmaschinen die Seite finden sollen.
4. Netlify: das Projekt auf öffentlich stellen.
5. Netlify, Functions: `register-abgleich` und `gewichte-anpassen` einmal mit „Run now“ starten und das Protokoll ansehen.
