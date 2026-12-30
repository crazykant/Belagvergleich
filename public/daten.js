// Register und Bewertungen vom Server, aufbereitet für alle Ansichten
import { flach, sichere } from './basis.js';
import { GENUG, METRIKEN } from './metriken.js';
import { GLATT, klemm, vorbereiten } from './motor.js';

export const D = { alle: [], nachId: new Map(), bewertet: [], skala: vorbereiten([]), M: {}, basis: [], stand: null, geprueft: null, da: false };
const hoerer = [];
export const beiAenderung = (f) => hoerer.push(f);
export const genug = (r) => r.n >= GENUG;

// Startwerte sind die Grundlage. Sie zählen mit ihrer Zahl an Bewertungen, die Bewertungen der Mitglieder kommen
// auf derselben Skala dazu. r.m = Zahl der Bewertungen von Mitgliedern
const setze = (r, z) => {
  r.z = z ?? null; r.m = z?.n ?? 0; r.n = r.m + (r.basis?.n ?? 0); r.w = {}; r.c = {};
  for (const k in METRIKEN) {
    const [x, c] = z?.[k] ?? [0, 0], b = r.basis?.werte[k], bn = b == null ? 0 : r.basis.n;
    if (c + bn) { r.w[k] = (x * c + (b ?? 0) * bn) / (c + bn); r.c[k] = c + bn; }
  }
};
function verteile(liste) {
  D.alle = D.alle.filter((r) => r.id > 0);
  for (const r of D.alle) r.basis = null;
  const nr = new Map(D.alle.flatMap((r) => r.nr.split(', ').filter(Boolean).map((n) => [n, r]))), name = new Map(D.alle.map((r) => [flach(r.voll), r]));
  D.basis = liste;
  D.basis.forEach((b, i) => {
    let r = [name.get(flach(`${b.marke} ${b.name}`)), nr.get(b.nr)].find((x) => x && !x.basis);
    // Nicht zugelassene Beläge und zweite Varianten derselben Nummer fehlen im Register. Sie sind nur zum Vergleichen da.
    if (!r) D.alle.push(r = { id: -1 - i, marke: b.marke, name: b.name, voll: `${b.marke} ${b.name}`, art: b.art ?? 'innen', nr: b.nr ?? '', zugelassen: b.zugelassen !== false, z: null, v: {} });
    r.basis = b;
  });
  D.nachId = new Map(D.alle.map((r) => [r.id, r]));
  for (const r of D.alle) setze(r, r.z);
}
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
  const [reg, w, start] = await Promise.all([j('register'), j('werte'), j('basis').catch((e) => (console.error(e), { liste: [] }))]);
  sichere('belagfinder-basis', null); // frühere Fassung hielt die Startwerte im Browser
  D.alle = reg.belaege.map(([id, m, name, art, nr, s]) => {
    const marke = reg.marken[m];
    return { id, marke, name, voll: `${marke} ${name}`, art: reg.arten[art], nr, zugelassen: !(s & 1), vorlaeufig: !!(s & 2), n: 0, w: {}, c: {}, v: {} };
  });
  const werte = new Map(w.werte.map((z) => [z.id, z]));
  for (const r of D.alle) r.z = werte.get(r.id) ?? null;
  verteile(start.liste);
  Object.assign(D, { stand: reg.stand, geprueft: reg.geprueft, dttb: reg.dttb, da: true });
  rechne();
}

// Nach einer eigenen Bewertung gelten die neuen Durchschnitte sofort.
export function neueWerte(id, z) {
  const r = D.nachId.get(id);
  if (r) { setze(r, z); rechne(); }
}
rechne();
