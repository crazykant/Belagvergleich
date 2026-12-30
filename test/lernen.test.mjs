import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { START, profil, rechenweg } from '../public/motor.js';
import { packe } from '../startwerte.mjs';
import { belaege, bogen, seitig, zufall } from './beispiel.mjs';
import { umgebung } from './ersatz.mjs';

// Erfundene Spieler, deren Zufriedenheit einer anderen Formel folgt (wahr). Sie testen einen von zehn passenden Belägen.
function rueckmeldungen(n, wahr, saat, { laerm = 1, urteile = false } = {}) {
  const z = zufall(saat), B = belaege(z);
  return Array.from({ length: n }, () => {
    const antworten = bogen(z), a = seitig(antworten), p = profil(a, 'v', null, wahr), hand = profil(a, 'v', null, { faktor: {}, start: {} });
    const belag = B.map((r) => [rechenweg(r, hand).p, r]).sort((x, y) => y[0] - x[0])[z.ganz(10)][1], urteil = {};
    if (urteile) for (const k of ['t', 's', 'h', 'o', 'b']) { const q = belag.v[k] - p.ziel[k] + z.normal() * .08; urteil[k] = q > .13 ? 1 : q < -.13 ? -1 : 0; }
    return { antworten, belag, vorher: null, urteil, zufrieden: Math.max(0, Math.min(10, Math.round((100 - rechenweg(belag, p).abzug - 45) / 5 + z.normal() * laerm))) };
  });
}
const leer = { faktor: {}, start: {} };

describe('Gewichte aus Rückmeldungen', () => {
  let u, Le;
  before(async () => { u = await umgebung(); Le = await u.lade('../lib/lernen'); });
  after(async () => { await u.ende(); });
  const lauf = (l, stand = leer, runden = 20) => { let k = 0, r; while (k < runden && (r = Le.runde(l, stand)).stand) { stand = r.stand; k++; } return { stand, k, bericht: r.bericht }; };

  it('wartet auf 30 Rückmeldungen', () => {
    const l = rueckmeldungen(29, { faktor: { h: 3 }, start: {} }, 3); assert.equal(Le.runde(l, leer).stand, null); assert.match(Le.runde(l, leer).bericht, /29 von 30/);
  });
  it('ändert je Runde höchstens ein Zehntel', () => {
    const l = rueckmeldungen(400, { faktor: { h: 2.5 }, start: { t: .7 } }, 3, { urteile: true }); let s = leer, geaendert = 0;
    for (let i = 0; i < 6; i++) {
      const r = Le.runde(l, s); if (!r.stand) break;
      for (const a in START) { const f = (r.stand.faktor[a] ?? 1) / (s.faktor[a] ?? 1); assert.ok(f > .894 && f < 1.106, `${a} ${f}`); assert.ok(Math.abs((r.stand.start[a] ?? START[a]) - (s.start[a] ?? START[a])) <= START[a] * .1 + 1e-3); }
      s = r.stand; geaendert++;
    }
    assert.ok(geaendert > 0);
  });
  it('macht wichtiger, was die Zufriedenheit bestimmt', () => {
    const { stand } = lauf(rueckmeldungen(400, { faktor: { h: 2.5 }, start: {} }, 3)); assert.ok(stand.faktor.h > 1.15); assert.ok((stand.faktor.s ?? 1) < 1 && (stand.faktor.o ?? 1) < 1);
  });
  it('lässt die Gewichte in Ruhe, wenn es nichts zu lernen gibt', () => {
    for (const n of [60, 400]) assert.deepEqual(lauf(rueckmeldungen(n, leer, 11, { laerm: 1.5 })).stand, leer);
  });
  it('verschiebt den Startwert, wenn viele dasselbe sagen', () => {
    const { stand } = lauf(rueckmeldungen(200, { faktor: {}, start: { t: .7 } }, 11, { urteile: true })); assert.ok(stand.start.t > .6 && stand.start.t < .75, String(stand.start.t)); assert.ok(Math.abs((stand.start.h ?? .5) - .5) < .04);
  });
  it('läuft als geplante Funktion mit der Datenbank zusammen', async () => {
    const z = zufall(9), B = belaege(z, 20), reg = (await u.db.query("select id, marke, name from belaege where art = 'innen' and nr <> '{}' order by id limit 20")).rows;
    process.env.STARTWERTE = packe(reg.map((r, i) => ({ marke: r.marke, name: r.name, nr: '', n: 60, werte: Object.fromEntries(Object.entries(B[i].w).filter(([k]) => k !== 'f').map(([k, x]) => [k, Math.round(x * 10) / 10])) })));
    const lies = async () => (await (await u.rufe('api', new Request('http://localhost/api/werte'))).json()).gewichte, lauf = () => u.lade('gewichte-anpassen').then((m) => m.default());
    try {
      await u.db.exec("insert into nutzer (id, name) select 'n' || i, 'Test' || i from generate_series(1, 60) i");
      for (let i = 0; i < 60; i++) {
        const f = bogen(z), r = i % 20, zu = Math.max(0, Math.min(10, Math.round(10 - 9 * Math.abs(B[r].v.h - profil(seitig(f), 'v', null, leer).ziel.h) * 2)));
        await u.db.query('insert into rueckmeldungen (nutzer, belag, seite, zufrieden, urteil, antworten, vorher_name) values ($1, $2, $3, $4, $5, $6, $7)', ['n' + (i + 1), reg[r].id, i % 2 ? 'v' : 'r', zu, JSON.stringify({ t: -1 }), JSON.stringify(f), i % 3 ? null : 'Gibt es nicht']);
        if (i === 28) { await lauf(); assert.equal((await u.db.query('select count(*)::int as n from gewichte')).rows[0].n, 0); }
      }
      u.geleert.length = 0; u.speicher.clear(); assert.equal((await lies()).zahl, 60);
      await lauf(); const g = await lies();
      assert.equal(g.fassung, 1); assert.ok(g.start.t > START.t, JSON.stringify(g)); assert.match(g.am, /^\d{4}-/); assert.ok(u.geleert.includes('werte'));
      assert.match((await u.db.query('select bericht from gewichte')).rows[0].bericht, /^60 Rückmeldungen/);
    } finally { delete process.env.STARTWERTE; }
  });
});
