import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { packe } from '../startwerte.mjs';
import { umgebung } from './ersatz.mjs';

for (const [treiber, kontext] of [['server', 'cookie'], ['serverless', 'betreiber']]) describe(`Schnittstellen (${treiber}, ${kontext})`, () => {
  let u, belag, noppe;
  const O = 'http://localhost', kekse = {};
  const ruf = async (weg, { als, methode = 'GET', d, origin = O } = {}) => {
    const h = { ...(als && kekse[als] && { cookie: 'nf_jwt=' + kekse[als] }), ...(origin && methode !== 'GET' && { origin }) };
    const a = await u.rufe('api', new Request(O + '/api/' + weg, { method: methode, headers: h, body: d === undefined ? undefined : typeof d === 'string' ? d : JSON.stringify(d) }));
    return { s: a.status, h: a.headers, d: await a.json() };
  };
  const neu = async (mail, name, bestaetigt = true) => {
    const D = u.dienst, p = (w, b) => D.antwort(new Request('http://x/', { method: 'POST', body: JSON.stringify(b) }), w).then((r) => r.json());
    await p('/signup', { email: mail, password: 'geheimgeheim', data: { benutzername: name } });
    if (bestaetigt) kekse[name] = (await p('/verify', { type: 'signup', token: D.mails.at(-1).token })).access_token;
    return D.finde(mail);
  };
  const W = { t: 8, s: 9, k: 7 };

  before(async () => { u = await umgebung({ treiber, kontext }); });
  after(async () => { await u.ende(); });

  it('liefert das ganze Register', async () => {
    const r = await ruf('register');
    assert.equal(r.s, 200); assert.equal(r.d.belaege.length, 1700); assert.equal(r.d.stand, '2026-11-01'); assert.match(r.d.geprueft, /^\d{4}-\d\d-\d\d$/);
    assert.equal(r.d.marken.length, 150);
    const z = (m, n) => r.d.belaege.find((b) => r.d.marken[b[1]] === m && b[2] === n);
    belag = z('Donic', 'BlueGrip S2')[0]; noppe = r.d.belaege.find((b) => b[3] === 2)[0];
    assert.equal(r.d.belaege.filter((b) => b[5] & 2).length, 9); assert.equal(typeof belag, 'number');
    assert.match(r.h.get('Netlify-CDN-Cache-Control'), /public, durable/);
    assert.equal(r.d.belaege.filter((b) => b[3] === 3).length, 56);
  });
  it('startet ohne Bewertungen und liegt im Zwischenspeicher', async () => {
    assert.deepEqual((await ruf('werte')).d, { werte: [], gewichte: { fassung: 0, faktor: {}, start: {}, zahl: 0, am: null } }); await ruf('werte'); assert.equal(u.aufrufe['/api/werte'], 1);
  });
  it('lässt niemanden ohne Anmeldung bewerten', async () => {
    assert.equal((await ruf('bewertung', { methode: 'POST', d: { belag, werte: W } })).s, 401); assert.equal((await ruf('ich')).s, 401);
    kekse.falsch = 'a.b.c'; assert.equal((await ruf('ich', { als: 'falsch' })).s, 401);
  });
  it('gibt vor der Bestätigung keinen Schlüssel aus', async () => {
    await neu('ohne@example.com', 'Ohne', false);
    const r = await u.dienst.antwort(new Request('http://x/', { method: 'POST', body: 'grant_type=password&username=ohne%40example.com&password=geheimgeheim' }), '/token');
    assert.equal(r.status, 400); assert.equal((await r.json()).error_description, 'Email not confirmed');
  });
  it('legt das Konto beim ersten Aufruf nach der Bestätigung an', async () => {
    await neu('anna@example.com', 'Anna');
    const r = await ruf('ich', { als: 'Anna' }); assert.equal(r.s, 200); assert.match(r.d.seit, /^\d{4}-\d\d-\d\d$/); delete r.d.seit; assert.deepEqual(r.d, { name: 'Anna', mail: 'anna@example.com', meine: [], tests: [] }); assert.equal(r.h.get('Cache-Control'), 'no-store');
  });
  it('prüft Benutzernamen', async () => {
    const f = async (name) => (await ruf('name', { methode: 'POST', d: { name } })).d;
    assert.deepEqual(await f('anna'), { gueltig: true, frei: false }); assert.deepEqual(await f('Jörg_1'), { gueltig: true, frei: true });
    for (const n of ['a b', 'ab', '.punkt', 'x'.repeat(21), '<b>x</b>', 5, null]) assert.deepEqual(await f(n), { gueltig: false, frei: false });
  });
  it('fragt bei doppeltem Namen nach einem neuen', async () => {
    await neu('zwei@example.com', 'ANNA');
    assert.deepEqual((await ruf('ich', { als: 'ANNA' })).d, { name: null, mail: 'zwei@example.com', wunsch: 'ANNA', meine: [], tests: [] });
    assert.equal((await ruf('bewertung', { als: 'ANNA', methode: 'POST', d: { belag, werte: W } })).s, 409);
    assert.equal((await ruf('ich', { als: 'ANNA', methode: 'POST', d: { name: 'anna' } })).s, 409); assert.equal((await ruf('ich', { als: 'ANNA', methode: 'POST', d: { name: 'x' } })).s, 400);
    assert.equal((await ruf('ich', { als: 'ANNA', methode: 'POST', d: { name: 'Zweiter' } })).d.name, 'Zweiter');
  });
  it('speichert eine Bewertung und leert den Zwischenspeicher', async () => {
    const r = await ruf('bewertung', { als: 'Anna', methode: 'POST', d: { belag, werte: { ...W, h: 4 } } });
    assert.equal(r.s, 200); assert.equal(r.d.neu, true); assert.deepEqual(r.d.werte, { id: belag, n: 1, t: [8, 1], s: [9, 1], k: [7, 1], h: [4, 1] });
    assert.deepEqual(r.d.meine.map((m) => [m.belag, m.werte]), [[belag, { k: 7, s: 9, t: 8, h: 4 }]]); assert.ok(u.geleert.includes('werte'));
    assert.equal((await ruf('werte')).d.werte.length, 1);
  });
  it('zählt je Konto nur einmal, auch beim zweiten Absenden', async () => {
    const r = await ruf('bewertung', { als: 'Anna', methode: 'POST', d: { belag, werte: { t: 6, s: 9, k: 8 } } });
    assert.equal(r.d.neu, false); assert.deepEqual(r.d.werte, { id: belag, n: 1, t: [6, 1], s: [9, 1], k: [8, 1] });
    const z = await ruf('bewertung', { als: 'ANNA', methode: 'POST', d: { belag, werte: { t: 9, s: 8, k: 8 } } });
    assert.deepEqual(z.d.werte, { id: belag, n: 2, t: [7.5, 2], s: [8.5, 2], k: [8, 2] });
  });
  it('weist falsche Werte ab', async () => {
    for (const w of [{ t: 8, s: 9 }, { ...W, k: 11 }, { ...W, k: -1 }, { ...W, k: 7.5 }, { ...W, k: '7' }, null]) assert.equal((await ruf('bewertung', { als: 'Anna', methode: 'POST', d: { belag, werte: w } })).s, 400);
    for (const b of [999999, 'x', 1.5, -1, 2 ** 40]) assert.equal((await ruf('bewertung', { als: 'Anna', methode: 'POST', d: { belag: b, werte: W } })).s, 404);
    assert.equal((await ruf('bewertung', { als: 'Anna', methode: 'POST', d: 'kein json' })).s, 400); assert.equal((await ruf('bewertung', { als: 'Anna', methode: 'POST', d: 'x'.repeat(3000) })).s, 413);
  });
  it('fragt bei Noppen und Anti andere Werte ab', async () => {
    assert.match((await ruf('bewertung', { als: 'Anna', methode: 'POST', d: { belag: noppe, werte: W } })).d.fehler, /Störwirkung/);
    const r = await ruf('bewertung', { als: 'Anna', methode: 'POST', d: { belag: noppe, werte: { t: 3, k: 6, x: 9, u: 8, o: 5 } } }); assert.deepEqual(r.d.werte, { id: noppe, n: 1, k: [6, 1], t: [3, 1], x: [9, 1], u: [8, 1] });
  });
  it('lehnt Anfragen von fremden Seiten ab', async () => {
    for (const origin of ['https://boese.example', null]) for (const [w, m] of [['bewertung', 'POST'], ['ich', 'DELETE'], ['bewertung?belag=' + belag, 'DELETE']]) assert.equal((await ruf(w, { als: 'Anna', methode: m, d: m === 'POST' ? { belag, werte: W } : undefined, origin })).s, 403);
  });
  it('löscht eine einzelne Bewertung', async () => {
    const r = await ruf('bewertung?belag=' + noppe, { als: 'Anna', methode: 'DELETE' }); assert.equal(r.d.werte, null); assert.equal(r.d.meine.length, 1);
    assert.equal((await ruf('bewertung', { als: 'Anna', methode: 'DELETE' })).s, 400);
  });
  it('nimmt eine Rückmeldung samt Fragebogen an und zählt sie', async () => {
    const f = { ttr: 2, schlag: 0, stoert: [0, 5], gegner: [1] }, post = (d, als = 'Anna') => ruf('rueckmeldung', { als, methode: 'POST', d: { belag, seite: 'v', zufrieden: 7, urteil: { t: 1, h: 0 }, antworten: f, ...d } });
    assert.equal((await post({}, null)).s, 401);
    const r = await post({ vorher: belag + 1 });
    assert.equal(r.s, 200); assert.equal(r.d.neu, true); assert.equal(r.d.gewichte.zahl, 1); assert.deepEqual(r.d.tests.map(({ am, ...x }) => x), [{ belag, seite: 'v', zufrieden: 7, urteil: { h: 0, t: 1 } }]);
    assert.equal((await ruf('werte')).d.gewichte.zahl, 1);
    const z = (await u.db.query('select antworten, vorher, vorher_name as name from rueckmeldungen')).rows[0]; assert.deepEqual(z, { antworten: f, vorher: belag + 1, name: null });
    // Ändern ohne neuen Fragebogen behält den alten, je Seite gibt es eine
    const a = await post({ antworten: undefined, zufrieden: 3, urteil: {} }); assert.equal(a.d.neu, false); assert.equal(a.d.tests[0].zufrieden, 3); assert.deepEqual((await u.db.query('select antworten from rueckmeldungen')).rows[0].antworten, f);
    assert.equal((await post({ seite: 'r', vorher: belag, vorherName: 'Alt 1' })).d.gewichte.zahl, 2); assert.deepEqual((await u.db.query("select vorher, vorher_name as name from rueckmeldungen where seite = 'r'")).rows[0], { vorher: null, name: 'Alt 1' });
  });
  it('weist falsche Rückmeldungen ab', async () => {
    const f = { ttr: 2 }, post = (d) => ruf('rueckmeldung', { als: 'Anna', methode: 'POST', d: { belag: belag + 2, seite: 'v', zufrieden: 7, urteil: {}, antworten: f, ...d } });
    for (const d of [{ seite: 'x' }, { zufrieden: 11 }, { zufrieden: null }, { zufrieden: 6.5 }, { urteil: { t: 2 } }, { urteil: { q: 1 } }, { urteil: { toString: 1 } }, { antworten: undefined }, { antworten: {} }, { antworten: { ttr: 99 } }, { antworten: { ttr: [1] } }, { antworten: { stoert: 1 } }, { antworten: { stoert: [1, 1] } }, { antworten: { name: 1 } }, { antworten: [1] }]) assert.equal((await post(d)).s, 400, JSON.stringify(d));
    for (const b of [noppe, 999999, -4]) assert.equal((await post({ belag: b })).s, 404);
    assert.equal((await ruf('rueckmeldung', { als: 'Anna', methode: 'POST', d: { belag }, origin: 'https://boese.example' })).s, 403);
  });
  it('löscht eine Rückmeldung', async () => {
    assert.equal((await ruf('rueckmeldung?belag=' + belag, { als: 'Anna', methode: 'DELETE' })).s, 400);
    const r = await ruf(`rueckmeldung?belag=${belag}&seite=r`, { als: 'Anna', methode: 'DELETE' }); assert.equal(r.d.tests.length, 1); assert.equal(r.d.gewichte.zahl, 1);
  });
  it('begrenzt neue Bewertungen pro Tag, Ändern geht weiter', async () => {
    const id = u.dienst.finde('zwei@example.com').id;
    await u.db.exec(`insert into bewertungen (nutzer, belag, tempo) select '${id}', id, 5 from belaege where id <> ${belag} order by id limit 39`);
    assert.equal((await ruf('bewertung', { als: 'ANNA', methode: 'POST', d: { belag: 1500, werte: { t: 5, k: 5, s: 5, x: 5 } } })).s, 429);
    assert.equal((await ruf('bewertung', { als: 'ANNA', methode: 'POST', d: { belag, werte: W } })).s, 200);
  });
  it('löscht das Konto samt Bewertungen', async () => {
    const id = u.dienst.finde('zwei@example.com').id, r = await ruf('ich', { als: 'ANNA', methode: 'DELETE' });
    if (kontext === 'cookie') return assert.equal(r.s, 502); // ohne Betreiberschlüssel geht nur der erste Schritt
    assert.deepEqual(r.d, { geloescht: true }); assert.equal(u.dienst.finde('zwei@example.com'), undefined);
    assert.equal((await u.db.query('select count(*)::int as n from bewertungen where nutzer = $1', [id])).rows[0].n, 0); assert.deepEqual((await ruf('name', { methode: 'POST', d: { name: 'Zweiter' } })).d, { gueltig: true, frei: true });
  });
  it('räumt auf, wenn ein Konto im Dashboard gelöscht wird', async () => {
    const id = u.dienst.finde('anna@example.com').id; await u.ereignis('identity', 'userDeleted', { user: { id } });
    for (const t of ['nutzer where id', 'rueckmeldungen where nutzer', 'bewertungen where nutzer']) assert.equal((await u.db.query(`select count(*)::int as n from ${t} = $1`, [id])).rows[0].n, 0);
  });
  it('zeigt Startwerte nur, solange die Seite verschlossen ist', async () => {
    const einer = { marke: 'Donic', name: 'BlueGrip S2', nr: '1-234', n: 15, werte: { t: 8.9, s: 9.2, k: 8.4, h: 6, o: 4.5 } };
    const frisch = async (seite) => { const x = await umgebung({ treiber, kontext }); x.extern.set(O, seite); const a = await x.rufe('api', new Request(O + '/api/basis')); const d = await a.json(); await x.ende(); return [a, d.liste]; };
    delete process.env.STARTWERTE; assert.deepEqual((await ruf('basis')).d, { liste: [] });
    process.env.STARTWERTE = packe([einer, { ...einer, name: 'Alt', zugelassen: false }]);
    try {
      u.zustand.besitzer = true; const r = await ruf('basis'); u.zustand.besitzer = false;
      assert.equal(r.h.get('cache-control'), 'no-store'); assert.equal(r.h.get('netlify-cdn-cache-control'), null);
      assert.deepEqual(r.d.liste[0], { ...einer, art: 'innen', zugelassen: true }); assert.equal(r.d.liste[1].zugelassen, false);
      assert.equal((await frisch(() => new Response(null, { status: 302, headers: { location: 'https://app.netlify.com/edge-access?x=1' } })))[1].length, 2);
      assert.equal((await frisch(() => new Response('', { status: 401 })))[1].length, 2);
      assert.equal((await frisch(() => new Response('Seite')))[1].length, 0);
      assert.equal((await frisch(() => new Response(null, { status: 301, headers: { location: O + '/start' } })))[1].length, 0);
      assert.equal((await frisch(() => { throw new Error('kein Netz'); }))[1].length, 0);
    } finally { delete process.env.STARTWERTE; }
  });
  it('kennt keine anderen Adressen', async () => { assert.equal((await ruf('gibtsnicht')).s, 404); });
});
