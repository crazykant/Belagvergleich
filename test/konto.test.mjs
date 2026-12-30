// Konten: anlegen, bestätigen, anmelden, Passwort. Dazu Eintrittskarte, Honigtopf, Bremsen und die eigenen Daten zum Herunterladen
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { nameMangel, pwMangel, wegwerf } from '../public/regeln.js';
import { PW, browser, karte, neuesKonto, umgebung } from './ersatz.mjs';

describe('Konten', () => {
  let u, K; const post = (b, weg, d) => b.ruf('konto/' + weg, { methode: 'POST', d }), eine = async (q, ...w) => (await u.db.query(q, w)).rows[0];
  const vorbei = (zeit = '1 hour') => u.db.exec(`update versuche set zeit = zeit - interval '${zeit}'`); // lässt Zeit vergehen, damit wieder Mails hinausgehen
  before(async () => { u = await umgebung(); K = await u.lade('../lib/karte'); });
  after(async () => { await u.ende(); });

  it('schickt eine herzliche Mail und schaltet das Konto erst nach dem Klick frei', async () => {
    const b = await neuesKonto(u, 'timo@example.com', 'Timo', false), m = u.mails.at(-1);
    assert.equal(m.an, 'timo@example.com'); assert.match(m.betreff, /^Willkommen beim Belagfinder!/); assert.match(m.von, /Belagfinder.*hallo@belagfinder\.test/); assert.match(m.text, /Danke, dass du dich für ein Konto bei uns entschieden hast/); assert.match(m.roh, /Content-ID: <kopf>/i); assert.doesNotMatch(m.text, /\*\*/);
    assert.equal((await b.ruf('ich')).s, 401); const vorher = await post(b, 'anmelden', { mail: 'timo@example.com', pw: PW }); assert.equal(vorher.s, 403); assert.equal(vorher.d.offenMail, true);
    const r = await post(b, 'bestaetigen', { schluessel: b.schluessel }); assert.equal(r.s, 200); assert.match(r.h.get('set-cookie'), /^__Host-sitzung=[\w-]{43}; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$/);
    assert.equal((await b.ruf('ich')).d.name, 'Timo'); assert.equal((await post(browser(u), 'bestaetigen', { schluessel: b.schluessel })).s, 410); // jeder Link gilt einmal
  });
  it('speichert Passwort, Anmeldung und Link nur als Prüfsumme', async () => {
    const b = await neuesKonto(u, 'summe@example.com', 'Summe'), n = await eine("select * from nutzer where name = 'Summe'"), s = await eine('select schluessel from sitzungen where nutzer = $1', n.id);
    assert.match(n.passwort, /^scrypt3\.[\w-]{22}\.[\w-]{43}$/); assert.ok(!JSON.stringify(n).includes(PW)); assert.ok(!b.keks.includes(s.schluessel)); assert.match(s.schluessel, /^[0-9a-f]{64}$/); assert.equal(n.betreiber, false);
  });
  it('lehnt Bots und falsche Angaben ab', async () => {
    const b = browser(u), gut = await karte(u), teile = gut.split('.'), d = { name: 'Bot', mail: 'bot@example.com', pw: PW, falle: '' }, vorher = u.mails.length;
    for (const [was, x] of Object.entries({ 'ohne Karte': {}, 'Honigtopf gefüllt': { karte: gut, falle: 'SEO' }, 'ohne Honigtopf': { karte: gut, falle: undefined }, 'gesperrter Name': { karte: gut, name: 'Admin' }, 'zu schnell': { karte: await karte(u, 1) }, 'zu alt': { karte: await karte(u, 8000) },
      'gefälschte Zeit': { karte: [teile[0], +teile[1] - 60, ...teile.slice(2)].join('.') }, 'leichter gemacht': { karte: [teile[0], teile[1], 0, teile[3], 0].join('.') }, 'nicht gelöst': { karte: [...teile.slice(0, 4), 'x'].join('.') }, 'kein Text': { karte: { a: 1 } },
      'Wegwerfadresse': { karte: gut, mail: 'x@mailinator.com' }, 'keine Adresse': { karte: gut, mail: 'bot' }, 'zwei Adressen': { karte: gut, mail: 'a@example.com,b@example.com' }, 'schwaches Passwort': { karte: gut, pw: 'passwort2026' }, 'Passwort mit Name': { karte: gut, pw: 'botbotbot12', name: 'botbot' } })) assert.equal((await post(b, 'neu', { ...d, ...x })).s, 400, was);
    assert.equal((await b.ruf('konto/neu', { methode: 'POST', d: { ...d, karte: gut }, von: 'https://boese.example' })).s, 403); assert.equal(u.mails.length, vorher);
    assert.equal((await post(b, 'neu', { ...d, karte: gut })).s, 200); assert.equal((await post(b, 'neu', { ...d, name: 'Zweimal', mail: 'zweimal@example.com', karte: gut })).s, 400); // jede Karte gilt einmal
  });
  it('gibt jeden Namen nur einmal her, aber erst mit bestätigter Adresse', async () => {
    const b = browser(u), n = await post(b, 'neu', { name: 'tiMO', mail: 'anders@example.com', pw: PW, falle: '', karte: await karte(u) }); assert.equal(n.s, 409); assert.equal(n.d.feld, 'name');
    const alt = await neuesKonto(u, 'vertipt@example.com', 'Vera', false), gut = await neuesKonto(u, 'vera@example.com', 'Vera'); // Tippfehler in der Adresse, also noch einmal
    assert.equal((await gut.ruf('ich')).d.mail, 'vera@example.com'); assert.equal((await post(browser(u), 'bestaetigen', { schluessel: alt.schluessel })).s, 410); assert.equal(await eine("select 1 from nutzer where mail = 'vertipt@example.com'"), undefined);
  });
  it('verrät nicht, ob es zu einer Adresse ein Konto gibt', async () => {
    await vorbei(); const b = browser(u), neu = async (name, mail) => (await post(b, 'neu', { name, mail, pw: PW, falle: '', karte: await karte(u) })), a = await neu('Neugierig', 'timo@example.com'), c = await neu('Neugierig', 'gibtsnoch@example.com');
    assert.deepEqual([a.s, a.d], [c.s, c.d]); assert.match(u.mails.at(-2).betreff, /schon ein Konto/); assert.equal(u.mails.at(-2).link, null);
    const [x, y] = [await post(b, 'anmelden', { mail: 'timo@example.com', pw: 'falsch falsch' }), await post(b, 'anmelden', { mail: 'niemand@example.com', pw: 'falsch falsch' })]; assert.deepEqual([x.s, x.d], [y.s, y.d]); assert.equal(x.s, 401);
    await vorbei(); const [v, w] = [await post(b, 'vergessen', { mail: 'timo@example.com' }), await post(b, 'vergessen', { mail: 'niemand@example.com' })]; assert.deepEqual([v.s, v.d], [w.s, w.d]);
  });
  it('bremst Mails und falsche Passwörter', async () => {
    const b = browser(u), v = () => post(b, 'vergessen', { mail: 'summe@example.com' }); await vorbei('2 days');
    assert.equal((await v()).s, 200); assert.equal((await v()).s, 429); // höchstens alle zwei Minuten
    for (let i = 0; i < 4; i++) { await vorbei('3 minutes'); assert.equal((await v()).s, 200); } await vorbei('3 minutes'); assert.match((await v()).d.fehler, /fünf Mails/);
    const falsch = (pw) => post(b, 'anmelden', { mail: 'Summe@example.com', pw }); for (let i = 0; i < 10; i++) assert.equal((await falsch('nein nein nein')).s, 401);
    assert.equal((await falsch(PW)).s, 429); await vorbei('16 minutes'); assert.equal((await falsch(PW)).s, 200); assert.equal(await eine("select 1 from versuche where was = 'falsch' and wer = 'summe@example.com'"), undefined);
  });
  it('setzt ein neues Passwort über den Link und meldet alle anderen ab', async () => {
    await vorbei('2 days'); const alt = await neuesKonto(u, 'karl@example.com', 'Karl'), b = browser(u); await vorbei();
    await post(b, 'vergessen', { mail: 'KARL@example.com' }); const m = u.mails.at(-1), schluessel = m.link.split('=')[1]; assert.match(m.link, /#passwort=/); assert.match(m.betreff, /Neues Passwort/);
    assert.equal((await post(b, 'passwort', { schluessel, pw: 'kurz' })).s, 400); assert.equal((await post(b, 'passwort', { schluessel, pw: 'fünf andere Wörter am Netz' })).s, 200); assert.equal((await b.ruf('ich')).d.name, 'Karl');
    assert.equal((await alt.ruf('ich')).s, 401); assert.equal((await post(browser(u), 'anmelden', { mail: 'karl@example.com', pw: PW })).s, 401); assert.match(u.mails.at(-1).betreff, /geändert/);
    assert.equal((await post(b, 'passwort', { schluessel, pw: 'noch ein anderes Passwort' })).s, 410);
    await vorbei(); await post(b, 'vergessen', { mail: 'karl@example.com' }); await u.db.exec("update links set erstellt = now() - interval '61 minutes'"); assert.equal((await post(browser(u), 'passwort', { schluessel: u.mails.at(-1).link.split('=')[1], pw: 'viel zu spät geklickt' })).s, 410);
  });
  it('ändert das Passwort nur mit dem alten', async () => {
    const b = browser(u), c = browser(u); for (const x of [b, c]) assert.equal((await post(x, 'anmelden', { mail: 'timo@example.com', pw: PW })).s, 200);
    const f = await post(b, 'passwort', { alt: 'falsch falsch', pw: 'fünf andere Wörter am Netz' }); assert.equal(f.s, 400); assert.equal(f.d.feld, 'alt'); assert.equal((await post(browser(u), 'passwort', { alt: PW, pw: 'fünf andere Wörter am Netz' })).s, 401);
    assert.equal((await post(b, 'passwort', { alt: PW, pw: 'fünf andere Wörter am Netz' })).s, 200); assert.equal((await b.ruf('ich')).s, 200); assert.equal((await c.ruf('ich')).s, 401);
  });
  it('beendet die Anmeldung beim Abmelden und nach 30 Tagen ohne Besuch', async () => {
    const b = await neuesKonto(u, 'gerd@example.com', 'Gerd'), keks = b.keks; await post(b, 'abmelden'); assert.equal(b.keks, ''); b.keks = keks; assert.equal((await b.ruf('ich')).s, 401);
    await post(b, 'anmelden', { mail: 'gerd@example.com', pw: PW }); await u.db.exec("update sitzungen set zuletzt = now() - interval '29 days'"); assert.equal((await b.ruf('ich')).s, 200); assert.ok((await eine("select max(zuletzt) > now() - interval '1 minute' as frisch from sitzungen")).frisch);
    await u.db.exec("update sitzungen set zuletzt = now() - interval '31 days'"); assert.equal((await b.ruf('ich')).s, 401);
  });
  it('macht die Aufgabe schwerer, wenn viele Konten auf einmal kommen', async () => {
    const b = browser(u), hole = async () => (await b.ruf('karte', { methode: 'POST' })).d.schwer; await u.db.exec("update karten set benutzt = now() - interval '2 hours'");
    assert.equal(await hole(), 13); await u.db.exec('insert into karten select gen_random_uuid() from generate_series(1, 400)'); assert.equal(await hole(), 18);
    await u.db.exec('insert into karten select gen_random_uuid() from generate_series(1, 9000)'); assert.equal(await hole(), K.SCHWER); await u.db.exec("update karten set benutzt = now() - interval '2 days'"); assert.equal(await hole(), 13);
  });
  it('gibt jedem Konto alle eigenen Daten zum Herunterladen und niemandem sonst', async () => {
    const b = await neuesKonto(u, 'ida@example.com', 'Ida'), { id: belag } = await eine("select id from belaege where name = 'BlueGrip S2'"), { id } = await eine("select id from nutzer where name = 'Ida'");
    await b.ruf('bewertung', { methode: 'POST', d: { belag, werte: { t: 8, s: 9, k: 7 } } }); await b.ruf('rueckmeldung', { methode: 'POST', d: { belag, seite: 'v', zufrieden: 7, urteil: { t: 1 }, antworten: { ttr: 2, eigen: { t: 8, s: 8, k: 8 } } } });
    const { h, d } = await b.ruf('daten'); assert.match(h.get('Content-Disposition'), /attachment/); assert.equal(d.konto.kennung, id); assert.equal(d.konto.mail, 'ida@example.com'); assert.equal(d.bewertungen[0].belag, 'Donic BlueGrip S2'); assert.equal(d.bewertungen[0].tempo, 8); assert.deepEqual(d.rueckmeldungen[0].antworten, { ttr: 2, eigen: { t: 8, s: 8, k: 8 } }); assert.ok(!JSON.stringify(d.bewertungen).includes(id)); assert.ok(!JSON.stringify(d).includes('scrypt'));
    assert.equal((await browser(u).ruf('daten')).s, 401);
  });
});

describe('Konten auf der verschlossenen Seite', () => {
  let u; before(async () => { u = await umgebung({ besitzer: true, post: false }); }); after(async () => { await u.ende(); });
  const neu = async (b, name, mail) => b.ruf('konto/neu', { methode: 'POST', d: { name, mail, pw: PW, falle: '', karte: await karte(u) } }), klick = (b, html) => b.ruf('konto/bestaetigen', { methode: 'POST', d: { schluessel: html.match(/#bestaetigen=([\w-]{43})/)[1] } });
  it('zeigt die Mail ohne Mailzugang auf der Seite, aber nur dort', async () => {
    const r = await neu(browser(u), 'Erste', 'erste@example.com'); assert.equal(r.d.vorschau.an, 'erste@example.com'); assert.match(r.d.vorschau.html, /src="\/bild\/mail\.jpg"/);
    u.zustand.besitzer = false; const o = await neu(browser(u), 'Offen', 'offen@example.com'); u.zustand.besitzer = true; assert.equal(o.s, 503); assert.equal(o.d.vorschau, undefined);
  });
  it('macht das erste bestätigte Konto zum Betreiber, kein weiteres', async () => {
    const a = browser(u), b = browser(u); await klick(a, (await neu(a, 'Chefin', 'chefin@example.com')).d.vorschau.html); await klick(b, (await neu(b, 'Gast', 'gast@example.com')).d.vorschau.html);
    assert.equal((await a.ruf('ich')).d.betreiber, true); assert.equal((await b.ruf('ich')).d.betreiber, undefined);
  });
  it('lässt ein altes Konto ohne Mail-Adresse mit demselben Namen übernehmen und behält seine Bewertungen', async () => {
    await u.db.exec("insert into nutzer (id, name, erstellt) values ('alt-1', 'Nils', now() - interval '9 days'); insert into bewertungen (nutzer, belag, tempo) values ('alt-1', 1, 8)");
    const b = browser(u); assert.equal((await b.ruf('name', { methode: 'POST', d: { name: 'nils' } })).d.frei, true); await klick(b, (await neu(b, 'Nils', 'nils@example.com')).d.vorschau.html); assert.deepEqual((await b.ruf('ich')).d.meine.map((m) => m.belag), [1]);
    await u.db.exec("insert into nutzer (id, name) values ('alt-2', 'Fremd')"); u.zustand.besitzer = false; const f = browser(u); assert.equal((await f.ruf('name', { methode: 'POST', d: { name: 'Fremd' } })).d.frei, false); assert.equal((await neu(f, 'Fremd', 'dieb@example.com')).s, 409); u.zustand.besitzer = true;
  });
});

it('lässt keine Namen zu, die nur gleich aussehen oder nach Betreiber klingen', () => {
  for (const n of ['Timo', 'Jörg_1', 'Łukasz', 'O.Neill', '007']) assert.equal(nameMangel(n), '', n);
  for (const n of ['Nіls', 'Ｎils', 'Αnna', 'J\u006f\u0308rg', 'admin', 'Belagfinder', 'support_1', 'ITTF', 'a b', '', null, 7]) assert.ok(nameMangel(n), String(n)); // kyrillisches i, breites N, griechisches A, zerlegtes ö
});
it('prüft Passwörter und Wegwerfadressen', () => {
  assert.equal(pwMangel('vier Wörter am Tisch', 'Timo', 'timo@example.com'), ''); for (const p of ['kurz', 'aaaaaaaaaaaa', '1234567890', 'passwort2026', 'Tischtennis1']) assert.ok(pwMangel(p), p);
  assert.ok(pwMangel('mustermuster1', 'Muster')); assert.ok(pwMangel('meinverein77x', 'Timo', 'meinverein@example.com')); assert.ok(wegwerf('a@mailinator.com') && wegwerf('a@x.yopmail.com') && !wegwerf('a@gmx.de'));
});
