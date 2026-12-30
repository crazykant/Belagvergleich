# Belagfinder Tischtennis

Website mit Fragebogen, Vergleich, Register aller von der ITTF zugelassenen Beläge und Bewertungen von angemeldeten Spielern.

## Aufbau

- `public/`: die Seite. `motor.js` rechnet die Empfehlung, `metriken.js` legt Metriken und Bewertungsbogen fest und gilt auch auf dem Server, `werte.js` fügt Register, Startwerte und Bewertungen zusammen, `konto.js` macht Anmeldung, Bewertung und Rückmeldung, `tests.js` merkt sich Beläge im Test, `schlaeger.js` ist die WebGL-Bühne mit dem Belagwechsel, `probe.js` klebt den gewählten Belag darauf, `praegung.js` zeichnet Name, Marke und Nummer als Höhenkarte, `regeln.js` prüft Benutzername, Passwort und Mail-Adresse und gilt auch auf dem Server, `bewegung.js` enthält alle Bewegungen, die auf einen Klick folgen, `ball.js` den Ball auf der Startseite, `404.html` erscheint bei jeder Adresse, die es nicht gibt.
- `build.mjs`: baut daraus den Ordner `dist`, den Netlify ausliefert. Programm und Stylesheet werden dabei zusammengefasst und verkleinert. Was erst später gebraucht wird, liegt unter `teile/` und lädt erst dann: Schläger in 3D, Konto, Ball. Außerdem entstehen der Ratgeber (Fragen, Wirkungen und Erklärungen aus `motor.js`), `robots.txt`, die Kopfangaben für Suchmaschinen und die Angaben im Impressum.
- `netlify/functions/api.mts`: Register, Durchschnitte, Konto, Bewertungen unter `/api/...`
- `netlify/functions/karte.mts` und `netlify/lib/karte.mts`: Eintrittskarte für neue Konten, siehe Schutz.
- `netlify/functions/seiten.mts`: das Register als fertige Seiten unter `/belaege` und `/belaege/marke`, dazu `/sitemap.xml`. Startwerte kommen dort nie vor.
- `netlify/functions/register-abgleich.mts`: sucht am 5. jedes Monats nach einer neuen Zulassungsliste (PDF des DTTB, freier Abgleich auf GitHub) und trägt Änderungen ein. Weicht eine Liste zu stark ab, ändert er nichts und schreibt den Grund in die Tabelle `abgleiche`.
- `netlify/functions/gewichte-anpassen.mts`: stellt jeden Montag die Gewichte aus den Rückmeldungen nach, die Rechnung steht in `netlify/lib/lernen.mts`.
- `netlify/ereignisse/identity.mts`: wird auf der öffentlichen Seite zur Funktion `identity`, prüft jede Registrierung, bevor Netlify das Konto anlegt, und löscht Bewertungen und Rückmeldungen, wenn ein Konto im Dashboard gelöscht wird.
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

- Beläge ohne Zulassung stehen nirgends zur Auswahl (`D.frei` in `daten.js`). Nur als jetzigen Belag kann man sie angeben.
- Der jetzige Belag zählt in drei Fragen: was stört, was bleiben soll, wie viel Umgewöhnung okay ist. Hat er zu wenig Bewertungen, zählt die eigene Einschätzung des Spielers wie 10 Bewertungen (`STELL.eigen`). Ohne Vergleich fallen die drei Fragen weg.

## Schutz

- Konten: Benutzername und Kennung sind in der Datenbank eindeutig, Groß- und Kleinschreibung zählt nicht. Namen wie „admin“ sind gesperrt, Wegwerfadressen auch.
- Registrierung, solange die Seite nicht öffentlich ist: Netlify legt das Konto direkt an, ohne Prüfung. Der Anmeldedienst käme hinter der Anmeldung bei Netlify nicht an die Prüfung heran, und jede Registrierung würde scheitern (Antwort 422). Fremde erreichen die Registrierung dort ohnehin nicht. `build.mjs` nimmt die Prüfung (`netlify/ereignisse/identity.mts`) deshalb erst mit `OEFFENTLICH=ja` auf.
- Registrierung auf der öffentlichen Seite: Feld, das nur Bots ausfüllen, dazu eine unterschriebene Karte mit Rechenaufgabe, 4 Sekunden bis 2 Stunden gültig und nur einmal verwendbar. Der Schlüssel dafür entsteht in der Datenbank. Je mehr neue Konten in einer Stunde, desto schwerer die Aufgabe.
- Anfragen: höchstens 100 je Minute und IP-Adresse an `/api/`, höchstens 10 Karten in 3 Minuten. Mehr als zwei solche Regeln erlaubt der kostenlose Tarif nicht.
- Kopfzeilen in `netlify.toml`: nur eigene Dateien, nur verschlüsselt, keine Einbettung in fremde Seiten.
- Fällt die Registrierung aus, steht der Grund im Protokoll der Funktion `identity` („Registrierung abgelehnt: …“).

## Gestaltung

- Die Seite ist ein Tisch von oben: Boden, weiße Linie, Tischfläche. Kopfzeile und Rand sind Ausschnitte desselben Fotos, gerechnet in Einheiten des Bildes (`--e` in `stil.css`).
- Rot ist Vorhand, Schwarz ist Rückhand, auch auf dem Schläger. Eine Schrift: Libre Franklin.
- Regeln für Aussehen und Bewegung stehen in `.ux-profile.md`, mit allen Ausnahmen.
- Ladezeit: Die Startseite trägt ihr Stylesheet in sich, der schwarze Schläger lädt nach dem roten, der Ball zuletzt. Ein kleines Skript im Kopf verhindert, dass bei `#fragen` erst die Startseite aufblitzt. Wer es ändert, trägt die neue Prüfsumme in `netlify.toml` ein, `npm test` nennt sie.
- Bilder und Lizenzen stehen in `public/lizenzen.txt`. Markennamen auf dem fotografierten Schläger sind entfernt, damit kein Hersteller bevorzugt wirkt.

## Testumgebung

Der Zweig `test` hat einen offenen Pull Request. Netlify baut dafür bei jeder Änderung eine Vorschau mit eigener Adresse und einer Kopie der Datenbank, im Kopf der Seite steht „Test“. Was dort bewertet oder gelöscht wird, ändert die echte Seite nicht. Nur die Konten gelten auf beiden, denn die Anmeldung gehört zum ganzen Projekt. Der Pull Request schließt sich beim Übernehmen, danach öffnet man einen neuen. Vorschauen kosten bei Netlify keine Credits, jede Veröffentlichung der echten Seite kostet 15.

Auf dem eigenen Rechner:

```
npm install
npm test               Formel, Lernen, Schnittstellen, Schutz und Registerabgleich
npm run pruefen        Typen
npm run build && npm run vorschau        Testserver auf http://localhost:8787
npm run vorschau 8788 beispiel           dasselbe mit frei erfundenen Bewertungen
npm run vorschau 8788 startwerte=datei.json   dasselbe mit Startwerten
npm run vorschau 8788 fertig             zeigt den Ordner dist, so wie Netlify ihn ausliefert
npm run vorschau 8788 oeffentlich        prüft neue Konten wie auf der öffentlichen Seite
```

Der Testserver ersetzt den Anmeldedienst von Netlify. Bestätigungsmails verschickt er nicht, ihre Links stehen unter `/__mails`.

## Vor dem öffentlichen Start

1. Netlify: Identity einschalten, Registrierung „Open“, automatische Bestätigung aus lassen, einmal mit echter Mail-Adresse durchspielen.
2. Netlify, Environment variables: `IMPRESSUM_NAME`, `IMPRESSUM_STRASSE`, `IMPRESSUM_ORT`, `IMPRESSUM_MAIL` und, wenn gewünscht, `IMPRESSUM_TELEFON` eintragen. So stehen die Angaben nie im Repository. Ohne Telefonnummer verschwindet die Zeile von selbst.
3. Genug Bewertungen sammeln: Sobald die Seite öffentlich ist, fallen die Startwerte weg. Vorschläge gibt es ab 5 Belägen mit je mehr als 5 Bewertungen.
4. Eigene Domain mit dem Projekt verbinden, das Zertifikat kommt von selbst.
5. `OEFFENTLICH` auf `ja` setzen und neu veröffentlichen. Dann dürfen Suchmaschinen die Seite aufnehmen. Fehlt im Impressum noch etwas, bricht der Build ab.
6. Netlify: das Projekt auf öffentlich stellen und die Sitemap bei der Google Search Console anmelden.
7. Netlify, Functions: `register-abgleich` und `gewichte-anpassen` einmal mit „Run now“ starten und das Protokoll ansehen.
