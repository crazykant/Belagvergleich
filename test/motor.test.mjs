import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { FRAGEN, GEWICHT, START, STELL, alleFragen, alsSeite, gelerntes, gueltig, lerne, nurSeite, profil, punkte, rangliste, rechenweg, staerke } from '../public/motor.js';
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
