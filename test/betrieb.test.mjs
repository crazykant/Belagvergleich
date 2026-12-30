// Nachrichten, Zählung, Übersicht für den Betreiber und Sicherungen samt Wiederherstellung
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { gunzipSync, gzipSync } from 'node:zlib';
import { PW, browser, karte, neuesKonto, umgebung } from './ersatz.mjs';

describe('Betrieb', () => {
  let u, chef, gast, S; const post = (b, weg, d) => b.ruf(weg, { methode: 'POST', d }), eine = async (q, ...w) => (await u.db.query(q, w)).rows[0];
  const alles = async () => { const t = {}; for (const x of ['belaege', 'nutzer', 'bewertungen', 'rueckmeldungen', 'gewichte', 'abgleiche', 'meldungen', 'zaehler']) t[x] = (await eine(`select count(*)::int as n, md5(coalesce(string_agg(x::text, '|' order by x::text), '')) as m from ${x} x`)); return t; };
  before(async () => {
    u = await umgebung({ besitzer: true }); S = await u.lade('../lib/sicherung'); chef = await neuesKonto(u, 'chefin@example.com', 'Chefin'); u.zustand.besitzer = false; gast = await neuesKonto(u, 'gast@example.com', 'Gast');
    await post(gast, 'bewertung', { belag: 1, werte: { t: 8, s: 9, k: 7 } }); await post(gast, 'rueckmeldung', { belag: 1, seite: 'v', zufrieden: 7, urteil: { t: 1 }, antworten: { ttr: 2, stoert: [0, 5] } });
    await u.db.exec(`insert into gewichte (faktor, start, rueckmeldungen, bericht) values ('{"t":1.1}', '{"s":0.6}', 30, 'Zeile 1\nZeile „2“')`);
  });
  after(async () => { await u.ende(); });

  it('nimmt Nachrichten an und gibt dem Betreiber Bescheid', async () => {
    const b = browser(u), d = { art: 'wert', belag: 1, text: 'Der Belag ist härter, als hier steht. <b>Wirklich</b>', mail: 'leser@example.com', falle: '' };
    assert.equal((await post(b, 'meldung', { ...d, karte: await karte(u) })).s, 200); const m = u.mails.at(-1); assert.equal(m.an, 'chefin@example.com'); assert.match(m.betreff, /Neue Nachricht/); assert.match(m.text, /härter/); assert.ok(!m.roh.includes('leser@example.com')); assert.ok(!/<b>Wirklich/.test(m.roh.replace(/=\n/g, '').split('text/html')[1]));
    for (const [was, x] of Object.entries({ 'ohne Karte': { karte: undefined }, 'Honigtopf': { falle: 'x' }, 'falscher Anlass': { art: 'werbung' }, 'leer': { text: ' ' }, 'zu lang': { text: 'x'.repeat(2001) }, 'falsche Adresse': { mail: 'leser' } })) assert.equal((await post(b, 'meldung', { ...d, karte: await karte(u), ...x })).s, 400, was);
    assert.equal((await b.ruf('meldung', { methode: 'POST', d, von: 'https://boese.example' })).s, 403);
    assert.equal((await post(b, 'meldung', { art: 'frage', text: 'Kommt bald mehr zu Anti?', falle: '', karte: await karte(u), belag: 99999999 })).s, 200); assert.equal((await eine('select count(*)::int as n from meldungen')).n, 2);
  });
  it('zählt Ereignisse ohne Personen und nur bekannte', async () => {
    const b = browser(u), e = ['besuch', 'seite:fragen', 'antwort:ttr', 'antwort:ttr', 'quatsch', { a: 1 }]; for (let i = 0; i < 3; i++) assert.equal((await post(b, 'zaehlen', { e })).s, 200); assert.equal((await post(b, 'zaehlen', { e: 'besuch' })).s, 200);
    assert.deepEqual((await u.db.query('select was, zahl from zaehler order by was')).rows, [{ was: 'antwort:ttr', zahl: 3 }, { was: 'besuch', zahl: 3 }, { was: 'seite:fragen', zahl: 3 }]);
    assert.deepEqual((await u.db.query("select column_name as n from information_schema.columns where table_name = 'zaehler' order by 1")).rows.map((r) => r.n), ['tag', 'was', 'zahl']);
  });
  it('zeigt die Übersicht nur dem Betreiber', async () => {
    for (const b of [gast, browser(u)]) { assert.equal((await b.ruf('betrieb')).s, 404); for (const w of ['betrieb/meldung', 'betrieb/sichern', 'betrieb/sicherung', 'betrieb/einspielen']) assert.equal((await post(b, w, { id: 1, pw: PW, datei: 'x' })).s, 404, w); }
    const { d } = await chef.ruf('betrieb'); assert.equal(d.zahlen.konten, 2); assert.equal(d.zahlen.bewertungen, 1); assert.equal(d.zahlen.reif, 0); assert.equal(d.meldungen.length, 2); assert.equal(d.besuche.length, 30); assert.equal(d.besuche.at(-1).zahl, 3); assert.equal(d.ereignisse['antwort:ttr'], 3); assert.equal(d.mail, true); assert.deepEqual(d.konten.map((k) => k.name).sort(), ['Chefin', 'Gast']); assert.ok(!JSON.stringify(d).includes('scrypt'));
    const { id } = d.meldungen.find((m) => m.art === 'wert'); assert.match(d.meldungen.find((m) => m.art === 'wert').name, /^Abros /);
    await post(chef, 'betrieb/meldung', { id, erledigt: true }); assert.equal((await chef.ruf('betrieb')).d.meldungen.find((m) => m.id === id).erledigt, true); await post(chef, 'betrieb/meldung', { id, erledigt: false }); assert.equal((await chef.ruf('betrieb')).d.meldungen.find((m) => m.id === id).erledigt, false);
    await post(chef, 'betrieb/meldung', { id, loeschen: true }); assert.equal((await chef.ruf('betrieb')).d.meldungen.length, 1);
  });
  it('sichert alles und prüft gleich, ob es sich wiederherstellen lässt, ohne etwas zu ändern', async () => {
    const vorher = await alles(), { s, d } = await post(chef, 'betrieb/sichern'); assert.equal(s, 200); assert.equal(d.mangel, ''); assert.ok(d.zeilen > 1700); assert.deepEqual(await alles(), vorher); assert.equal((await chef.ruf('ich')).s, 200); assert.equal((await post(chef, 'betrieb/sichern')).s, 429);
    const l = (await chef.ruf('betrieb')).d.sicherungen; assert.equal(l.length, 1); assert.equal(l[0].datei, d.datei);
  });
  it('spielt eine Sicherung ein und stellt den alten Stand her', async () => {
    const datei = (await chef.ruf('betrieb')).d.sicherungen[0].datei, stand = await alles();
    await post(gast, 'bewertung', { belag: 2, werte: { t: 1, s: 1, k: 1 } }); await u.db.exec("delete from bewertungen where belag = 1; update belaege set name = 'Kaputt' where id = 5"); assert.notDeepEqual(await alles(), stand);
    assert.equal((await post(chef, 'betrieb/einspielen', { datei, pw: 'falsch falsch' })).s, 400); assert.equal((await post(chef, 'betrieb/einspielen', { datei: '../../x', pw: PW })).s, 404); assert.equal((await post(chef, 'betrieb/einspielen', { datei, pw: PW })).s, 200);
    assert.deepEqual(await alles(), stand); assert.equal((await chef.ruf('ich')).s, 401); assert.equal((await post(chef, 'konto/anmelden', { mail: 'chefin@example.com', pw: PW })).s, 200); // alle sind abgemeldet, die Passwörter gelten weiter
    const { id } = await eine("insert into belaege (marke, name, art, gesehen) values ('Neu', 'Neu', 'innen', '2026-12-31') returning id"); assert.ok(id > 1700); await u.db.query('delete from belaege where id = $1', [id]); // die Nummern laufen richtig weiter
  });
  it('gibt eine Sicherung nur mit Passwort heraus und erkennt kaputte Dateien', async () => {
    const { datei } = (await chef.ruf('betrieb')).d.sicherungen.at(-1), hole = (pw) => u.rufe('api', new Request('http://localhost/api/betrieb/sicherung', { method: 'POST', headers: { cookie: chef.keks, origin: 'http://localhost' }, body: JSON.stringify({ datei, pw }) }));
    assert.equal((await hole('falsch falsch')).status, 400); const a = await hole(PW); assert.match(a.headers.get('content-disposition'), /belagfinder-.*\.json\.gz/); const b = Buffer.from(await a.arrayBuffer()), i = JSON.parse(gunzipSync(b)); assert.equal(JSON.parse(i.tabellen.belaege).length, 1700); assert.ok(!('sitzungen' in i.tabellen));
    assert.throws(() => S.auspacken(gzipSync('{"fassung":1,"tabellen":{}}')), /keine vollständige/); assert.throws(() => S.auspacken(b.subarray(0, 500)));
  });
  it('bringt gelöschte Konten beim Einspielen nicht zurück', async () => {
    const weg = await neuesKonto(u, 'weg@example.com', 'Weg'); await post(weg, 'bewertung', { belag: 7, werte: { t: 5, s: 5, k: 5 } }); await u.db.exec("update sicherungen set erstellt = erstellt - interval '2 minutes'");
    const { datei } = (await post(chef, 'betrieb/sichern')).d; assert.equal((await weg.ruf('ich', { methode: 'DELETE' })).s, 200); assert.equal((await post(chef, 'betrieb/einspielen', { datei, pw: PW })).s, 200);
    assert.equal(await eine("select 1 from nutzer where name = 'Weg'"), undefined); assert.equal(await eine('select 1 from bewertungen where belag = 7'), undefined); assert.ok(u.geleert.includes('register') && u.geleert.includes('werte'));
    assert.deepEqual((await u.db.query("select column_name as n from information_schema.columns where table_name = 'geloescht' order by 1")).rows.map((r) => r.n), ['am', 'id']); assert.equal((await post(chef, 'konto/anmelden', { mail: 'chefin@example.com', pw: PW })).s, 200);
  });
  it('räumt nach festen Fristen auf', async () => {
    await u.db.exec("insert into nutzer (id, name, mail, passwort, erstellt) values ('x1', 'Nie', 'nie@example.com', 'x', now() - interval '3 days'); insert into meldungen (art, text, erstellt, erledigt) values ('frage', 'alt und erledigt', now() - interval '100 days', now() - interval '91 days'), ('frage', 'sehr alt', now() - interval '13 months', null); insert into zaehler values (current_date - 800, 'besuch', 1); insert into sicherungen (datei, zeilen, bytes, erstellt) values ('uralt.json.gz', 1, 1, now() - interval '36 days')");
    await S.raeumeAuf(); await S.sichere(); assert.equal((await eine("select count(*)::int as n from nutzer where name = 'Nie'")).n, 0); assert.equal((await eine('select count(*)::int as n from meldungen')).n, 1); assert.equal((await eine('select count(*)::int as n from zaehler where tag < current_date - 730')).n, 0); assert.equal(await eine("select 1 from sicherungen where datei = 'uralt.json.gz'"), undefined);
  });
});
