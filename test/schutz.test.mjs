// Registrierung: Eintrittskarte, Honigtopf, Namen, Passwörter und die eigenen Daten zum Herunterladen
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { nameMangel, pwMangel, wegwerf } from '../public/regeln.js';
import { umgebung } from './ersatz.mjs';

const loese = (karte, schwer) => { for (let n = 0; ; n++) if (Math.clz32(createHash('sha256').update(`${karte}.${n}`).digest().readUInt32BE(0)) >= schwer) return `${karte}.${n}`; };
describe('Schutz der Konten', () => {
  let u, K;
  const O = 'http://localhost';
  const hole = async () => (await u.rufe('karte', new Request(O + '/api/karte', { method: 'POST', headers: { origin: O } }))).json();
  // Karte, als wäre sie schon eine Weile alt: Unterschrift mit dem Schlüssel aus der Datenbank
  const alt = async (sek, schwer = 13) => { const { createHmac, randomUUID } = await import('node:crypto'), s = (await u.db.query('select wert from schluessel')).rows[0].wert, t = `${randomUUID()}.${Math.floor(Date.now() / 1000) - sek}.${schwer}`; return loese(`${t}.${createHmac('sha256', s).update(t).digest('hex')}`, schwer); };
  const meldeAn = async (data, email = `t${Math.random()}@example.com`) => (await u.dienst.antwort(new Request('http://x/', { method: 'POST', body: JSON.stringify({ email, password: 'vier Wörter am Tisch', data }) }), '/signup')).status;
  before(async () => { u = await umgebung({ pruefen: true }); K = await u.lade('../lib/karte'); });
  after(async () => { await u.ende(); });

  it('legt ein Konto mit gelöster Karte an und behält nur den Namen', async () => {
    assert.equal(await meldeAn({ benutzername: 'Timo', karte: await alt(10), falle: '' }, 'timo@example.com'), 200);
    assert.deepEqual(u.dienst.finde('timo@example.com').daten, { benutzername: 'Timo' });
  });
  it('lehnt alles andere ab', async () => {
    const gut = await alt(10), teile = gut.split('.');
    for (const [was, d] of Object.entries({
      'ohne Angaben': undefined, 'ohne Karte': { benutzername: 'Bot', falle: '' }, 'ohne Honigtopf': { benutzername: 'Bot', karte: gut }, 'Honigtopf gefüllt': { benutzername: 'Bot', karte: gut, falle: 'SEO' },
      'gesperrter Name': { benutzername: 'Admin', karte: gut, falle: '' }, 'zu schnell': { benutzername: 'Bot', karte: await alt(1), falle: '' }, 'zu alt': { benutzername: 'Bot', karte: await alt(8000), falle: '' },
      'gefälschte Zeit': { benutzername: 'Bot', karte: [teile[0], +teile[1] - 60, ...teile.slice(2)].join('.'), falle: '' }, 'leichter gemacht': { benutzername: 'Bot', karte: [teile[0], teile[1], 0, teile[3], 0].join('.'), falle: '' }, 'nicht gelöst': { benutzername: 'Bot', karte: [...teile.slice(0, 4), 'x'].join('.'), falle: '' }, 'kein Text': { benutzername: 'Bot', karte: { a: 1 }, falle: '' },
    })) assert.equal(await meldeAn(d), 401, was);
    assert.equal(await meldeAn({ benutzername: 'Bot', karte: gut, falle: '' }, 'x@mailinator.com'), 401); // Wegwerfadresse, die Karte bleibt unbenutzt
    assert.equal(await meldeAn({ benutzername: 'Einmal', karte: gut, falle: '' }), 200); assert.equal(await meldeAn({ benutzername: 'Zweimal', karte: gut, falle: '' }), 401); // jede Karte gilt einmal
    assert.equal(u.dienst.nutzer.size, 2);
  });
  it('macht die Aufgabe schwerer, wenn viele Konten auf einmal kommen', async () => {
    assert.equal((await hole()).schwer, 13); await u.db.exec('insert into karten select gen_random_uuid() from generate_series(1, 400)'); assert.equal((await hole()).schwer, 18);
    await u.db.exec('insert into karten select gen_random_uuid() from generate_series(1, 9000)'); assert.equal((await hole()).schwer, K.SCHWER);
    await u.db.exec("update karten set benutzt = now() - interval '2 days'"); assert.equal((await hole()).schwer, 13); assert.equal(await K.pruefeKarte(await alt(10)), null); assert.equal((await u.db.query('select count(*)::int as n from karten')).rows[0].n, 1);
  });
  it('lässt keine Namen zu, die nur gleich aussehen oder nach Betreiber klingen', () => {
    for (const n of ['Timo', 'Jörg_1', 'Łukasz', "O.Neill", '007']) assert.equal(nameMangel(n), '', n);
    for (const n of ['Nіls', 'Ｎils', 'Αnna', 'J\u006f\u0308rg', 'admin', 'Belagfinder', 'support_1', 'ITTF', 'a b', '', null, 7]) assert.ok(nameMangel(n), String(n)); // kyrillisches i, breites N, griechisches A, zerlegtes ö
  });
  it('prüft Passwörter und Wegwerfadressen', () => {
    assert.equal(pwMangel('vier Wörter am Tisch', 'Timo', 'timo@example.com'), ''); for (const p of ['kurz', 'aaaaaaaaaaaa', '1234567890', 'passwort2026', 'Tischtennis1']) assert.ok(pwMangel(p), p);
    assert.ok(pwMangel('mustermuster1', 'Muster')); assert.ok(pwMangel('meinverein77x', 'Timo', 'meinverein@example.com')); assert.ok(wegwerf('a@mailinator.com') && wegwerf('a@x.yopmail.com') && !wegwerf('a@gmx.de'));
  });
  it('gibt jedem Konto alle eigenen Daten zum Herunterladen und niemandem sonst', async () => {
    const D = u.dienst, p = (w, b) => D.antwort(new Request('http://x/', { method: 'POST', body: JSON.stringify(b) }), w).then((r) => r.json());
    const cookie = 'nf_jwt=' + (await p('/verify', { type: 'signup', token: D.finde('timo@example.com').confirmation })).access_token, id = D.finde('timo@example.com').id;
    const ruf = (weg, o = {}) => u.rufe('api', new Request(O + '/api/' + weg, { ...o, headers: { cookie, origin: O } })), belag = (await u.db.query("select id from belaege where name = 'BlueGrip S2'")).rows[0].id;
    await ruf('ich'); await ruf('bewertung', { method: 'POST', body: JSON.stringify({ belag, werte: { t: 8, s: 9, k: 7 } }) }); await ruf('rueckmeldung', { method: 'POST', body: JSON.stringify({ belag, seite: 'v', zufrieden: 7, urteil: { t: 1 }, antworten: { ttr: 2, eigen: { t: 8, s: 8, k: 8 } } }) });
    const a = await ruf('daten'), d = await a.json(); assert.match(a.headers.get('Content-Disposition'), /attachment/);
    assert.equal(d.konto.kennung, id); assert.equal(d.konto.mail, 'timo@example.com'); assert.equal(d.bewertungen[0].belag, 'Donic BlueGrip S2'); assert.equal(d.bewertungen[0].tempo, 8); assert.deepEqual(d.rueckmeldungen[0].antworten, { ttr: 2, eigen: { t: 8, s: 8, k: 8 } }); assert.ok(!JSON.stringify(d.bewertungen).includes(id));
    assert.equal((await u.rufe('api', new Request(O + '/api/daten'))).status, 401);
  });
});
