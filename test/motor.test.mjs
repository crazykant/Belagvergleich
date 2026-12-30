import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { BEZUG, FRAGEN, GEWICHT, START, STELL, alleFragen, alsSeite, beantwortet, gelerntes, geschaetzt, gueltig, lerne, nurSeite, profil, punkte, rangliste, rechenweg, staerke, vergleichsbelag } from '../public/motor.js';
import { belaege, bogen, seitig, zufall } from './beispiel.mjs';

const nah = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} statt ${b}`);
describe('Formel', () => {
  const z = zufall(5), B = belaege(z);
  afterEach(() => lerne());

  it('hat 21 Fragen, und jede Wirkung gehört zu einer bekannten Eigenschaft', () => {
    assert.equal(alleFragen().length, 21); assert.equal(FRAGEN.length, 5);
    for (const [id, , , opt] of alleFragen()) for (const [t, w] of opt) for (const [a, x] of Object.entries(w)) { assert.ok(a in START, `${id}: ${a}`); assert.ok(x && Math.abs(x) <= .5, `${id}, ${t}: ${x}`); }
  });
  it('rechnet Wunsch und Wichtigkeit nach der Formel', () => {
    const p = profil({ armzug_v: 0 }, 'v', null), s = p.spur.h; // kurz und eher langsam: Härte -0,30
    nah(p.ziel.h, START.h + STELL.weite * Math.tanh(-.3 * STELL.steil)); nah(p.gew.h, GEWICHT.h + STELL.zuschlag * .3); assert.deepEqual(s.antworten, [['Wie sieht dein Armzug aus?', 'kurz und eher langsam', -.3]]);
    nah(p.ziel.t, START.t); nah(p.gew.t, GEWICHT.t * STELL.still); // keine Antwort dazu
  });
  it('nimmt für jede Seite nur ihre Antworten', () => {
    const a = { armzug_v: 0, armzug_r: 2, ttr: 0 }; assert.ok(profil(a, 'v', null).ziel.h < profil(a, 'r', null).ziel.h);
    assert.deepEqual(nurSeite(a, 'r'), { ttr: 0, armzug: 2 }); assert.deepEqual(alsSeite({ ttr: 0, armzug: 2 }, 'r'), { ttr: 0, armzug_r: 2 });
  });
  it('verlangt bei einem Kritikpunkt mehr, als der alte Belag hat', () => {
    const akt = B[3], p = profil({ stoert_v: [1] }, 'v', akt); assert.ok(p.ziel.t >= Math.min(1, akt.v.t + .15) - 1e-9); assert.equal(p.spur.t.regeln[0][0], 'mindestens');
    nah(p.gew.t, GEWICHT.t + STELL.zuschlag * .35 + STELL.stoert);
    const q = profil({ stoert_v: [2], bleibt_v: [1] }, 'v', akt); assert.ok(q.ziel.t <= akt.v.t); nah(q.ziel.s, .25 * START.s + .75 * akt.v.s); assert.deepEqual(q.spur.s.regeln.map((x) => x[0]), ['bleibt']);
  });
  it('teilt den ganzen Abzug auf die Zeilen des Rechenwegs auf', () => {
    for (let i = 0; i < 60; i++) {
      const p = profil(seitig(bogen(z, [])), 'v', i % 3 ? B[i % 40] : null), r = B[(i * 7) % 40], w = rechenweg(r, p);
      nah(w.zeilen.reduce((s, x) => s + x.punkte, w.umPunkte), w.abzug, 1e-6); assert.equal(w.p, punkte(r, p)); assert.equal(w.p, Math.round(100 - w.abzug)); assert.equal(w.zeilen.length, 10); assert.ok(w.p >= 0 && w.p <= 100);
      if (i % 3 && p.halten) assert.ok(w.um > 0 || r === p.akt);
    }
  });
  it('schlägt nie den alten oder einen nicht zugelassenen Belag vor', () => {
    const L = B.map((r, i) => ({ ...r, zugelassen: i % 4 !== 0 })), e = rangliste(L, { ...seitig(bogen(z)), belag_v: L[1].id }, 'v');
    assert.equal(e.top.length, 3); assert.ok(e.top.every((x) => x.r !== L[1] && x.r.zugelassen)); assert.equal(e.akt.r, L[1]); assert.match(staerke(e.p, e.top[0].r), /mm/);
  });
  it('startet ohne Vergleichsbelag neutral und lässt die Fragen zum jetzigen Belag weg', () => {
    const a = { ...seitig(bogen(z, [])), belag_v: B[2].id }, o = { ...a, ohne: 1 }, rein = Object.fromEntries(Object.entries(a).filter(([k]) => !BEZUG[k.replace(/_[vr]$/, '')] && !k.startsWith('belag')));
    assert.deepEqual(rangliste(B, o, 'v').alle.map((x) => [x.r.id, x.p]), rangliste(B, rein, 'v').alle.map((x) => [x.r.id, x.p])); assert.equal(rangliste(B, o, 'v').akt, null);
    const leer = profil({ ohne: 1, stoert_v: [0], bleibt_v: [1], umstieg: 0 }, 'v', null); for (const k in START) { nah(leer.ziel[k], START[k]); assert.equal(leer.spur[k].d, 0); } assert.equal(leer.halten, 0);
    assert.ok(!Object.keys(nurSeite(o, 'v')).some((k) => BEZUG[k]));
  });
  it('vergleicht einen Belag ohne Bewertungen mit der eigenen Einschätzung', () => {
    const neu = { id: 999, voll: 'Neu', art: 'innen', zugelassen: true, n: 0, w: {}, c: {}, v: {} }, e = { t: 9, s: 8, k: 9, h: 7 }, a = { belag_v: 999, stoert_v: [1], eigen: { 999: e } };
    assert.equal(vergleichsbelag(neu, {}), null); assert.equal(vergleichsbelag(neu, { eigen: { 999: { t: 9, s: 8 } } }), null); assert.ok(geschaetzt(e) && !geschaetzt({ t: 1 }));
    const r = rangliste(B, a, 'v', neu); assert.equal(r.akt.r.w.t, 9); assert.ok(r.akt.r.eigen && r.akt.r.v.f > 0); assert.equal(r.p.spur.t.regeln[0][0], 'mindestens'); assert.equal(neu.n, 0); assert.deepEqual(neu.w, {});
    const wenig = { ...B[0], id: 998, n: 2, c: Object.fromEntries(Object.keys(B[0].c).map((k) => [k, 2])) }, m = vergleichsbelag(wenig, { eigen: { 998: { t: 5, s: 5, k: 5 } } }); nah(m.w.t, (wenig.w.t * 2 + 5 * STELL.eigen) / (2 + STELL.eigen));
    assert.equal(vergleichsbelag(B[0], { eigen: { [B[0].id]: e } }), B[0]); assert.deepEqual(nurSeite(a, 'v').eigen, e); assert.equal(nurSeite(a, 'r').eigen, undefined);
    assert.ok(gueltig({ ttr: 1, eigen: e })); for (const f of [{ eigen: e }, { ttr: 1, eigen: { x: 1 } }, { ttr: 1, eigen: { t: 11 } }, { ttr: 1, eigen: 5 }]) assert.equal(gueltig(f), false);
  });
  it('weiß erst nach einer Antwort etwas über eine Schlägerseite', () => {
    const [allgemein] = alleFragen().filter(([, , t]) => !['s', 'm'].includes(t)), [einseitig] = alleFragen().filter(([id, , t]) => ['s', 'm'].includes(t) && !BEZUG[id]), [bezug] = Object.keys(BEZUG), seiten = (a) => ['v', 'r'].map((s) => beantwortet(a, s));
    assert.deepEqual(seiten({}), [false, false]);
    assert.deepEqual(seiten({ belag_v: 1, staerke_v: '2,0 mm', eigen: { 1: { t: 8 } } }), [false, false]); // der jetzige Belag allein ist noch keine Antwort
    assert.deepEqual(seiten({ [allgemein[0]]: 0 }), [true, true]);
    assert.deepEqual(seiten({ [einseitig[0] + '_v']: einseitig[2] === 'm' ? [0] : 0, [einseitig[0] + '_r']: einseitig[2] === 'm' ? [] : null }), [true, false]);
    const typ = alleFragen().find(([id]) => id === bezug)[2], k = ['s', 'm'].includes(typ) ? bezug + '_v' : bezug;
    assert.equal(beantwortet({ [k]: typ === 'm' || typ === 'x' ? [0] : 0 }, 'v'), true); assert.equal(beantwortet({ ohne: true, [k]: typ === 'm' || typ === 'x' ? [0] : 0 }, 'v'), false);
  });
  it('wendet gelernte Faktoren und Startwerte an', () => {
    const vor = profil({ armzug_v: 0 }, 'v', null); lerne({ fassung: 2, faktor: { h: 1.5 }, start: { t: .6 }, zahl: 40 });
    const nach = profil({ armzug_v: 0 }, 'v', null); nah(nach.gew.h, vor.gew.h * 1.5); nah(nach.ziel.t, .6); assert.equal(gelerntes().fassung, 2);
    lerne(undefined); assert.equal(gelerntes().fassung, 0); nah(profil({}, 'v', null).ziel.t, START.t);
  });
  it('prüft gespeicherte Fragebögen', () => {
    for (let i = 0; i < 20; i++) assert.ok(gueltig(bogen(z, [])));
    for (const f of [null, [], {}, { ttr: 6 }, { ttr: -1 }, { ttr: '1' }, { stoert: 0 }, { stoert: [] }, { stoert: [0, 0] }, { gibtsnicht: 0 }]) assert.equal(gueltig(f), false);
  });
});
