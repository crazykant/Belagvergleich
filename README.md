# Belagfinder Tischtennis

Website mit Fragebogen, Vergleich, Register aller von der ITTF zugelassenen Beläge und Bewertungen von angemeldeten Spielern.

## Aufbau

- `public/`: die Seite. `motor.js` rechnet die Empfehlung, `metriken.js` legt Metriken und Bewertungsbogen fest und gilt auch auf dem Server, `werte.js` fügt Register, Startwerte und Bewertungen zusammen, `konto.js` macht Anmeldung, Bewertung und Rückmeldung, `tests.js` merkt sich Beläge im Test, `schlaeger.js` ist die WebGL-Bühne mit dem Belagwechsel, `probe.js` klebt den gewählten Belag darauf, `praegung.js` zeichnet Name, Marke und Nummer als Höhenkarte, `regeln.js` prüft Benutzername, Passwort und Mail-Adresse und gilt auch auf dem Server, `link.js` packt die Antworten in den Link zum Ergebnis, `teilen.js` verschickt ihn und füllt das Blatt für den Drucker, `kontakt.js` ist das Formular unter `/kontakt`, `zaehlen.js` zählt ohne Personen, `betrieb.js` ist die Übersicht für den Betreiber unter `#betrieb`, `bewegung.js` enthält alle Bewegungen, die auf einen Klick folgen, `ball.js` den Ball auf der Startseite, `404.html` erscheint bei jeder Adresse, die es nicht gibt.
- `seiten/`: die festen Seiten Über den Belagfinder, Kontakt, Impressum, Datenschutz und Barrierefreiheit. Kopf und Fuß bekommen sie beim Bauen.
- `build.mjs`: baut daraus den Ordner `dist`, den Netlify ausliefert. Programm und Stylesheet werden dabei zusammengefasst und verkleinert. Was erst später gebraucht wird, liegt unter `teile/` und lädt erst dann: Schläger in 3D, Konto, Ball, Teilen, Übersicht. Außerdem entstehen der Ratgeber (Fragen, Wirkungen und Erklärungen aus `motor.js`), `robots.txt`, die Kopfangaben für Suchmaschinen und die Angaben im Impressum. Wird die Startseite zu groß, bricht der Build ab (`GRENZE`).
- `netlify/functions/api.mts`: verteilt alle Anfragen unter `/api/...`. Die Arbeit machen die Dateien in `netlify/lib`: `anmeldung.mts` und `konto.mts` Konten und Anmeldung, `mail.mts` Texte, Aussehen und Versand der Mails, `betrieb.mts` Nachrichten, Zählung und Übersicht, `sicherung.mts` Sicherungen.
- `netlify/functions/karte.mts` und `netlify/lib/karte.mts`: Eintrittskarte für neue Konten und Nachrichten, siehe Schutz.
- `netlify/functions/seiten.mts`: das Register als fertige Seiten unter `/belaege` und `/belaege/marke`, dazu `/sitemap.xml`. Startwerte kommen dort nie vor.
- `netlify/functions/register-abgleich.mts`: sucht am 5. jedes Monats nach einer neuen Zulassungsliste (PDF des DTTB, freier Abgleich auf GitHub) und trägt Änderungen ein. Weicht eine Liste zu stark ab, ändert er nichts und schreibt den Grund in die Tabelle `abgleiche`.
- `netlify/functions/gewichte-anpassen.mts`: stellt jeden Montag die Gewichte aus den Rückmeldungen nach, die Rechnung steht in `netlify/lib/lernen.mts`.
- `netlify/functions/sichern.mts`: räumt jeden Tag auf, was seine Frist hinter sich hat. Sonntags legt die Funktion eine Sicherung aller Daten an und spielt sie zur Probe ein. Fünf Wochen bleiben liegen, herunterladen und einspielen geht unter `#betrieb`.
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

## Konten und Mails

- Die Seite verwaltet ihre Konten selbst: Passwörter als scrypt-Prüfsumme, die Anmeldung in einem Cookie, das Skripte nicht lesen können, 30 Tage gültig. Links in Mails gelten einmal, zum Bestätigen zwei Tage, fürs Passwort eine Stunde. Gespeichert ist davon nur die Prüfsumme.
- Mails gehen über einen gewöhnlichen Mailzugang hinaus. Bei Netlify unter Environment variables: `MAIL_SERVER`, `MAIL_PORT` (465, wenn nichts dasteht), `MAIL_NUTZER`, `MAIL_PASSWORT`, `MAIL_ABSENDER`. `MAIL_ANBIETER` (Name und Anschrift) steht im Datenschutz.
- Ohne Mailzugang zeigt die Seite Mails selbst an, aber nur, solange sie hinter der Anmeldung bei Netlify liegt. Öffentlich gäbe es dann keine Registrierung, deshalb bricht der Build mit `OEFFENTLICH=ja` ohne Mailzugang ab.
- Das erste bestätigte Konto auf der nicht öffentlichen Seite gehört dem Betreiber. Nur dieses Konto sieht `#betrieb`.

## Schutz

- Konten: Benutzername und Kennung sind in der Datenbank eindeutig, Groß- und Kleinschreibung zählt nicht. Namen wie „admin“ sind gesperrt, Wegwerfadressen auch.
- Registrierung und Kontakt: Feld, das nur Bots ausfüllen, dazu eine unterschriebene Karte mit Rechenaufgabe, 4 Sekunden bis 2 Stunden gültig und nur einmal verwendbar. Der Schlüssel dafür entsteht in der Datenbank. Je mehr davon in einer Stunde kommen, desto schwerer die Aufgabe.
- Ob es zu einer Mail-Adresse ein Konto gibt, verrät die Seite nie. Nach 10 falschen Passwörtern in 15 Minuten ist für diese Adresse Pause, Mails gibt es alle 2 Minuten und höchstens 5 am Tag.
- Anfragen: höchstens 100 je Minute und IP-Adresse an `/api/`, höchstens 10 Karten in 3 Minuten. Mehr als zwei solche Regeln erlaubt der kostenlose Tarif nicht.
- Kopfzeilen in `netlify.toml`: nur eigene Dateien, nur verschlüsselt, keine Einbettung in fremde Seiten.
- Fällt die Registrierung aus, steht der Grund im Protokoll der Funktion `api`.

## Gestaltung

- Die Seite ist ein Tisch von oben in einer dunklen Halle: Boden, Rand, weiße Linie, Platte. Kopfzeile und Rand sind Ausschnitte desselben Fotos, gerechnet in Einheiten des Bildes (`--e` in `stil.css`).
- Rot ist Vorhand. Die Rückhand ist auf dem Schläger schwarz, in Punkten und Balken hell, weil Schwarz auf dunklem Grund verschwindet.
- Schrift: zwei Schnitte aus Mona Sans, unter eigenem Namen, weil der Name geschützt ist (`fonts/breit.woff2`, `fonts/text.woff2`).
- Regeln für Aussehen und Bewegung stehen in `.ux-profile.md`, mit allen Ausnahmen.
- Ladezeit: Die Startseite trägt ihr Stylesheet in sich, der schwarze Schläger lädt nach dem roten, der Ball zuletzt. Ein kleines Skript im Kopf verhindert, dass bei `#fragen` erst die Startseite aufblitzt. Wer es ändert, trägt die neue Prüfsumme in `netlify.toml` ein, `npm test` nennt sie.
- Bilder und Lizenzen stehen in `public/lizenzen.txt`. Markennamen auf dem fotografierten Schläger sind entfernt, damit kein Hersteller bevorzugt wirkt.

## Testumgebung

Der Zweig `test` hat einen offenen Pull Request. Netlify baut dafür bei jeder Änderung eine Vorschau mit eigener Adresse und einer Kopie der Datenbank, im Kopf der Seite steht „Test“. Was dort bewertet oder gelöscht wird, ändert die echte Seite nicht, das gilt auch für Konten. Der Pull Request schließt sich beim Übernehmen, danach öffnet man einen neuen. Vorschauen kosten bei Netlify keine Credits, jede Veröffentlichung der echten Seite kostet 15.

Auf dem eigenen Rechner:

```
npm install
npm test               Formel, Lernen, Schnittstellen, Schutz und Registerabgleich
npm run pruefen        Typen
npm run build && npm run vorschau        Testserver auf http://localhost:8787
npm run vorschau 8788 beispiel           dasselbe mit frei erfundenen Bewertungen
npm run vorschau 8788 startwerte=datei.json   dasselbe mit Startwerten
npm run vorschau 8788 fertig             zeigt den Ordner dist, so wie Netlify ihn ausliefert
npm run vorschau 8788 oeffentlich        verhält sich wie die öffentliche Seite, Mails stehen unter /__mails
```

## Vor dem öffentlichen Start

1. Mailzugang eintragen (siehe Konten und Mails) und die Registrierung einmal mit einer echten Mail-Adresse durchspielen.
2. Netlify, Environment variables: `IMPRESSUM_NAME`, `IMPRESSUM_STRASSE`, `IMPRESSUM_ORT`, `IMPRESSUM_MAIL` und, wenn gewünscht, `IMPRESSUM_TELEFON` eintragen. So stehen die Angaben nie im Repository. Ohne Telefonnummer verschwindet die Zeile von selbst.
3. Genug Bewertungen sammeln: Sobald die Seite öffentlich ist, fallen die Startwerte weg. Vorschläge gibt es ab 5 Belägen mit je mehr als 5 Bewertungen.
4. Eigene Domain mit dem Projekt verbinden, das Zertifikat kommt von selbst.
5. `OEFFENTLICH` auf `ja` setzen und neu veröffentlichen. Dann dürfen Suchmaschinen die Seite aufnehmen. Fehlt im Impressum noch etwas, bricht der Build ab.
6. Netlify: das Projekt auf öffentlich stellen und die Sitemap bei der Google Search Console anmelden.
7. Netlify, Functions: `register-abgleich` und `gewichte-anpassen` einmal mit „Run now“ starten und das Protokoll ansehen.

## Umzug zu einem anderen Anbieter

Gebraucht werden Node.js ab 22, PostgreSQL, zeitgesteuerte Aufgaben, HTTPS und ein Mailzugang. Einfacher Webspace reicht nicht. An Netlify hängen nur noch diese Stellen: die Datenbankverbindung in `netlify/lib/db.mts`, der Zwischenspeicher (`purgeCache`) in `api.mts` und den beiden Zeitaufgaben, die Frage, ob die Seite verschlossen ist, in `anfrage.mts`, und das Verteilen der Adressen auf die Funktionen, das `test/server.mjs` schon einmal nachbaut. Sicherungen landen statt bei Netlify in einem Ordner, wenn `ABLAGE_ORDNER` gesetzt ist. Die Daten kommen mit einer Sicherung aus `#betrieb` mit, samt Konten und Passwörtern.
