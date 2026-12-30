import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, describe, it } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { umgebung } from './ersatz.mjs';

const DATEN = new URL('daten/', import.meta.url), wurzel = new URL('..', import.meta.url).pathname;
const html = (n) => gunzipSync(readFileSync(new URL(n, DATEN))).toString(), pdf = () => new Uint8Array(readFileSync(new URL('liste_test.pdf', DATEN)));

describe('Registerabgleich', () => {
  let u, A;
  const zeile = async (marke, name) => (await u.db.query('select id, name, art, art_vorlaeufig as vorl, nr, zugelassen from belaege where marke = $1 and name = $2', [marke, name])).rows[0];
  const zahl = async (wo = 'true') => (await u.db.query(`select count(*)::int as n from belaege where ${wo}`)).rows[0].n;
  before(async () => {
    u = await umgebung();
    await build({ entryPoints: [wurzel + 'netlify/lib/abgleich.mts'], bundle: true, packages: 'external', platform: 'node', format: 'esm', outfile: wurzel + '.netlify/test/abgleich.mjs', logLevel: 'error' });
    A = await import(pathToFileURL(wurzel + '.netlify/test/abgleich.mjs'));
  });

  it('macht Namen aus Großbuchstaben lesbar', () => {
    for (const [a, b] of [['TENERGY 05', 'Tenergy 05'], ['HURRICANE III', 'Hurricane III'], ['EVOLUTION MX-P', 'Evolution MX-P'], ['JEKYLLHYDE C575', 'Jekyll & Hyde C57.5'], ['GRASS D TECS', 'Grass D TecS'], ['STAR EVOLVE SPONGE S', 'Star Evolve Sponge S'], ['DefenderS', 'DefenderS']]) assert.equal(A.schoen(a), b);
  });
  it('ändert nichts, wenn die Liste schon eingespielt ist', async () => {
    const l = A.ausGithub(html('larc_2026-11.html.gz')); assert.equal(l.stand, '2026-11-01'); assert.equal(l.eintraege.length, 1420);
    const r = await A.einspielen(l); assert.deepEqual([r.erfolg, r.neu, r.entfallen], [true, 0, 0]); assert.equal(await zahl(), 1700);
  });
  it('bringt eine ältere Liste nichts zurück', async () => {
    const r = await A.einspielen(A.ausGithub(html('larc_2026-01.html.gz'))); assert.deepEqual([r.erfolg, r.neu, r.entfallen], [true, 0, 0]); assert.equal(await zahl('not zugelassen'), 0);
  });
  it('liest das PDF', async () => {
    const l = await A.ausPdf(pdf()); assert.equal(l.stand, '2027-01-01'); assert.equal(l.eintraege.length, 1706);
    const f = (nr) => l.eintraege.find((e) => e.nr === nr); assert.deepEqual(f('03-005'), { nr: '03-005', marke: 'Andro', name: 'Blowfish +', art: 'kurz' });
    assert.equal(f('49-001')?.marke ?? 'Yinhe', 'Yinhe'); assert.ok(!l.eintraege.some((e) => e.marke.includes('Milky')));
    assert.deepEqual(l.eintraege.filter((e) => e.name === 'Piranja Neu'), [{ nr: null, marke: 'Donic', name: 'Piranja Neu', art: 'lang' }]);
    assert.equal(l.eintraege.filter((e) => !e.nr).length, 295); assert.equal(l.eintraege.filter((e) => e.art === 'anti').length, 56);
  });
  it('spielt das PDF ein: neue, weggefallene, umbenannte und getrennte Beläge', async () => {
    // Zwei Beläge, die unter einem Namen gelandet sind, muss das PDF wieder trennen.
    await u.db.exec(`delete from belaege where name = 'Blowfish +'; update belaege set nr = '{03-004,03-005}' where name = 'Blowfish'; update belaege set name = 'Defenders' where nr = '{106-006}'`);
    const alt = await zeile('Andro', 'Blowfish'), mama = await zeile('Butterfly', 'Magnitude'); assert.deepEqual(alt.nr, ['03-004', '03-005']);
    await u.db.exec(`insert into nutzer (id, name) values ('n', 'Tester'); insert into bewertungen (nutzer, belag, tempo) values ('n', ${alt.id}, 7), ('n', (select id from belaege where marke = 'Abros' and name = 'Volaras 7'), 5)`);
    const r = await A.einspielen(await A.ausPdf(pdf())); assert.equal(r.erfolg, true, r.meldung);
    assert.deepEqual((await zeile('Andro', 'Blowfish')).nr, ['03-004']); assert.equal((await zeile('Andro', 'Blowfish')).id, alt.id); assert.deepEqual((await zeile('Andro', 'Blowfish +')).nr, ['03-005']);
    assert.deepEqual((await zeile('Butterfly', 'Magnitude')).nr, mama.nr); assert.equal((await zeile('Donic', 'Bluegrip S9')).vorl, false);
    assert.equal((await zeile('Abros', 'Volaras 7')).zugelassen, false); assert.ok(await zeile('Air', 'DefenderS')); assert.equal(await zeile('Air', 'Defenders'), undefined);
    // Einer getrennt, zwei neu. Weg ist Volaras 7 und mit ihm die neun Nummern, die nur im neueren Abgleich standen.
    assert.deepEqual([r.neu, r.entfallen], [3, 10]); assert.equal(await zahl(), 1702); assert.equal(await zahl('not zugelassen'), 10);
    assert.equal((await u.db.query('select count(*)::int as n from bewertungen')).rows[0].n, 2);
  });
  it('findet beim zweiten Mal nichts mehr zu tun', async () => {
    const r = await A.einspielen(await A.ausPdf(pdf())); assert.deepEqual([r.neu, r.entfallen, r.meldung], [0, 0, '']);
  });
  it('lässt das Register bei einer verdächtigen Liste in Ruhe', async () => {
    const l = await A.ausPdf(pdf()), vorher = await zahl('zugelassen'); l.stand = '2027-04-01';
    const halb = await A.einspielen({ ...l, eintraege: l.eintraege.slice(0, 700) }); assert.equal(halb.erfolg, false); assert.match(halb.meldung, /Nummern gelesen/);
    const fremd = await A.einspielen({ ...l, eintraege: l.eintraege.map((e, i) => ({ ...e, name: 'X' + i, nr: e.nr && '9' + e.nr.slice(-6).padStart(6, '0') })) }); assert.equal(fremd.erfolg, false);
    assert.equal(await zahl('zugelassen'), vorher);
  });
  it('erkennt echte Änderungen zwischen Januar und November 2026', async () => {
    await u.db.exec(`delete from bewertungen; delete from belaege; delete from abgleiche`);
    const jan = A.ausGithub(html('larc_2026-01.html.gz')); assert.equal(jan.eintraege.length, 1365);
    await u.db.query(`insert into belaege (marke, name, art, nr, gesehen) select marke, name, 'innen', array_agg(nr), '2026-01-23' from jsonb_to_recordset($1::jsonb) as x(marke text, name text, nr text) group by marke, name`, [JSON.stringify(jan.eintraege)]);
    const vorher = await zahl(), r = await A.einspielen(A.ausGithub(html('larc_2026-11.html.gz'))); assert.equal(r.erfolg, true, r.meldung);
    console.log(`Januar ${vorher} Beläge, neu ${r.neu}, entfallen ${r.entfallen}`);
    assert.equal(r.entfallen, 45); assert.ok(r.neu >= 95 && r.neu <= 100); assert.match(r.meldung, /\+ Donic Coppa E1/); assert.match(r.meldung, /- Nittaku Fastarc P-1/);
    assert.equal((await zeile('Donic', 'Coppa E1')).vorl, true);
  });
  it('läuft als Ganzes: holt beide Quellen, meldet Fehler und leert den Zwischenspeicher', async () => {
    const jahr = new Date(), q = (n) => new Date(Date.UTC(jahr.getUTCFullYear(), Math.floor(jahr.getUTCMonth() / 3) * 3 - n * 3, 1)).toISOString().slice(0, 10), P = (s) => `https://www.tischtennis.de/fileadmin/documents/Satzungen_Ordnungen/Zulassung/${s}_LARC.pdf`;
    await u.db.exec(`delete from abgleiche`); u.geleert.length = 0;
    u.extern.set(P(q(0)), () => new Response('nicht da', { status: 404 })); u.extern.set(P(q(1)), () => new Response('kein pdf')); u.extern.set('https://raw.githubusercontent.com/etbuti/ittf-larc-offline-check/main/LARC_Check.html', () => new Response(html('larc_2026-11.html.gz')));
    await (await u.lade('register-abgleich')).default();
    const p = (await u.db.query('select quelle, stand::text as stand, erfolg, meldung from abgleiche order by id')).rows; assert.equal(p.length, 2);
    assert.equal(p[0].quelle, 'dttb'); assert.equal(p[0].erfolg, false); assert.deepEqual([p[1].quelle, p[1].stand, p[1].erfolg], ['github', '2026-11-01', true]); assert.deepEqual(u.geleert, ['register']);
  });
});
