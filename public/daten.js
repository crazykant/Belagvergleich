// Register und Bewertungen vom Server, aufbereitet für alle Ansichten
import { sichere } from './basis.js';
import { GENUG } from './metriken.js';
import { GLATT, klemm, lerne, vorbereiten } from './motor.js';
import { setze, verteile } from './werte.js';

export const D = { alle: [], nachId: new Map(), bewertet: [], frei: [], skala: vorbereiten([]), M: {}, basis: [], stand: null, geprueft: null, da: false };
const hoerer = [];
export const beiAenderung = (f) => hoerer.push(f);
export const genug = (r) => r.n >= GENUG;

// Lage der Werte auf den Vergleichsstreifen: links der kleinste, rechts der größte bewertete Belag
function rechne() {
  D.bewertet = D.alle.filter((r) => r.n > 0);
  D.frei = D.alle.filter((r) => r.zugelassen); // alles übrige gibt es nur noch als jetzigen Belag
  for (const r of D.alle) r.v = {};
  D.skala = vorbereiten(D.bewertet);
  for (const k of [...GLATT, 'x', 'u']) {
    const w = D.frei.filter((r) => r.n > 0).map((r) => r.w[k]).filter((x) => x != null).sort((a, b) => a - b), lo = w[0], hi = w.at(-1);
    const pos = (x) => 1 + 98 * (hi > lo ? klemm((x - lo) / (hi - lo)) : .5);
    D.M[k] = { zahl: w.length, lo, hi, mitte: w[(w.length - 1) >> 1], pos, werte: w };
  }
  hoerer.forEach((f) => f());
}

// Alle bewerteten Beläge als Hügel in einem Feld von 100 mal 40: Wo er hoch ist, liegen viele. Jeder Wert ist eine kleine Glocke, der Hügel
// ist ihre Summe. Bei weniger als 12 Belägen wäre das eine erfundene Form, dann steht dort je Belag ein Strich.
export const AB_HUEGEL = 12;
export function huegel(k) {
  const q = D.M[k];
  if (q.bild) return q.bild;
  const x = q.werte.map(q.pos);
  if (x.length < AB_HUEGEL) return (q.bild = x.map((p) => `M${(p - .5).toFixed(1)} 40V24h1V40Z`).join(''));
  const n = x.length, mitte = x.reduce((s, a) => s + a, 0) / n, streu = Math.sqrt(x.reduce((s, a) => s + (a - mitte) ** 2, 0) / n), breit = Math.max(3, 1.06 * Math.min(streu, (x[(n * 3) >> 2] - x[n >> 2]) / 1.34 || streu) * n ** -.2);
  const zahl = new Map(); for (const a of x) { const r = Math.round(a); zahl.set(r, (zahl.get(r) ?? 0) + 1); }
  const h = Array.from({ length: 51 }, (_, i) => { let s = 0; for (const [a, c] of zahl) s += c * Math.exp(-((2 * i - a) ** 2) / (2 * breit * breit)); return s; }), max = Math.max(...h);
  return (q.bild = `M0 40${h.map((y, i) => `L${2 * i} ${(40 - y / max * 39).toFixed(1)}`).join('')}L100 40Z`);
}

export async function hole() {
  const j = async (weg) => { const a = await fetch('/api/' + weg); if (!a.ok) throw new Error(weg + ' ' + a.status); return a.json(); };
  const [reg, w, start] = await Promise.all([j('register'), j('werte'), j('basis').catch((e) => (console.error(e), { liste: [] }))]);
  sichere('belagfinder-basis', null); // frühere Fassung hielt die Startwerte im Browser
  D.alle = reg.belaege.map(([id, m, name, art, nr, s]) => {
    const marke = reg.marken[m];
    return { id, marke, name, voll: `${marke} ${name}`, art: reg.arten[art], nr, zugelassen: !(s & 1), vorlaeufig: !!(s & 2), n: 0, w: {}, c: {}, v: {} };
  });
  const werte = new Map(w.werte.map((z) => [z.id, z]));
  for (const r of D.alle) r.z = werte.get(r.id) ?? null;
  D.basis = start.liste; D.alle = verteile(D.alle, D.basis); D.nachId = new Map(D.alle.map((r) => [r.id, r]));
  lerne(w.gewichte); // aus Rückmeldungen gelernte Gewichte, am Anfang leer
  Object.assign(D, { stand: reg.stand, geprueft: reg.geprueft, dttb: reg.dttb, da: true });
  rechne();
}

// Nach einer eigenen Bewertung gelten die neuen Durchschnitte sofort.
export function neueWerte(id, z) {
  const r = D.nachId.get(id);
  if (r) { setze(r, z); rechne(); }
}
rechne();
