// Register und Bewertungen vom Server, aufbereitet für alle Ansichten
import { GENUG } from './metriken.js';
import { GLATT, klemm, vorbereiten } from './motor.js';

export const D = { alle: [], nachId: new Map(), bewertet: [], skala: vorbereiten([]), M: {}, stand: null, geprueft: null, da: false };
const hoerer = [];
export const beiAenderung = (f) => hoerer.push(f);
export const genug = (r) => r.n >= GENUG;

const setze = (r, z) => {
  r.n = z?.n ?? 0; r.w = {}; r.c = {};
  for (const k in z) if (Array.isArray(z[k])) [r.w[k], r.c[k]] = z[k];
};

// Lage der Werte auf den Vergleichsstreifen: links der kleinste, rechts der größte bewertete Belag
function rechne() {
  D.bewertet = D.alle.filter((r) => r.n > 0);
  for (const r of D.alle) r.v = {};
  D.skala = vorbereiten(D.bewertet);
  for (const k of [...GLATT, 'x', 'u']) {
    const w = D.bewertet.map((r) => r.w[k]).filter((x) => x != null).sort((a, b) => a - b), lo = w[0], hi = w.at(-1);
    const pos = (x) => 1 + 98 * (hi > lo ? klemm((x - lo) / (hi - lo)) : .5);
    D.M[k] = { zahl: w.length, lo, hi, mitte: w[(w.length - 1) >> 1], pos, pfad: [...new Set(w.map((x) => Math.round(x * 10) / 10))].map((x) => `M${pos(x).toFixed(1)} 0V7`).join('') };
  }
  hoerer.forEach((f) => f());
}

export async function hole() {
  const j = async (weg) => { const a = await fetch('/api/' + weg); if (!a.ok) throw new Error(weg + ' ' + a.status); return a.json(); };
  const [reg, w] = await Promise.all([j('register'), j('werte')]);
  D.alle = reg.belaege.map(([id, m, name, art, nr, s]) => {
    const marke = reg.marken[m];
    return { id, marke, name, voll: `${marke} ${name}`, art: reg.arten[art], nr, zugelassen: !(s & 1), vorlaeufig: !!(s & 2), n: 0, w: {}, c: {}, v: {} };
  });
  D.nachId = new Map(D.alle.map((r) => [r.id, r]));
  for (const z of w.werte) { const r = D.nachId.get(z.id); if (r) setze(r, z); }
  Object.assign(D, { stand: reg.stand, geprueft: reg.geprueft, dttb: reg.dttb, da: true });
  rechne();
}

// Nach einer eigenen Bewertung gelten die neuen Durchschnitte sofort.
export function neueWerte(id, z) {
  const r = D.nachId.get(id);
  if (r) { setze(r, z); rechne(); }
}
rechne();
