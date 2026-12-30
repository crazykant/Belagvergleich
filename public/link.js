// Der Link zu einem Ergebnis enthält die Antworten selbst. Er steht hinter dem #, geht also nie an den Server.
// Aufbau: Fassung, je Antwort ein Zeichen (bei mehreren möglichen Antworten zwei), dann mit Punkten getrennt die beiden jetzigen Beläge, ihre Stärken und die eigene Einschätzung.
import { MEHRERE, SCHAETZEN, alleFragen, felder } from './motor.js';

const FASSUNG = '1', STAERKEN = ['1,5 mm', '1,8 mm', '2,0 mm', '2,1 mm bis max'];
const F = alleFragen().flatMap((q) => felder(q).map((k) => ({ k, n: q[3].length, viele: !!MEHRERE[q[2]] })));
const LANG = F.reduce((s, f) => s + (f.viele ? 2 : 1), 0), z = (x) => x.toString(36);

export function verschluessle(ant) {
  const fragen = F.map(({ k, viele }) => (viele ? (ant[k]?.length ? z(ant[k].reduce((s, i) => s + 2 ** i, 0)).padStart(2, '0') : '--') : ant[k] == null ? '-' : z(ant[k]))).join('');
  const belag = ['v', 'r'].map((s) => (!ant.ohne && ant['belag_' + s] > 0 ? ant['belag_' + s] : null));
  const eigen = belag.map((id) => { const e = id && ant.eigen?.[id]; return e ? SCHAETZEN.map((k) => (e[k] == null ? '-' : z(e[k]))).join('') : ''; });
  return `${FASSUNG}${fragen}.${[...belag.map((id) => (id ? z(id) : '')), ['v', 'r'].map((s) => { const i = STAERKEN.indexOf(ant['staerke_' + s]); return i < 0 ? '-' : i; }).join('').replace(/^--$/, ''), ...eigen, ant.ohne ? 'o' : ''].join('.')}`.replace(/\.+$/, '');
}

// Gibt null zurück, wenn der Link kaputt ist oder zu einer anderen Fassung des Fragebogens gehört.
export function entschluessle(code) {
  const [kopf, bv = '', br = '', st = '', ev = '', er = '', o = ''] = code.split('.'), ant = {};
  if (kopf[0] !== FASSUNG || kopf.length !== LANG + 1) return null;
  let i = 1;
  for (const { k, n, viele } of F) {
    const teil = kopf.slice(i, i += viele ? 2 : 1); if (/^-+$/.test(teil)) continue;
    const x = parseInt(teil, 36); if (Number.isNaN(x) || x >= (viele ? 2 ** n : n)) return null;
    ant[k] = viele ? Array.from({ length: n }, (_, j) => j).filter((j) => x >> j & 1) : x;
  }
  if (o === 'o') return { ...ant, ohne: 1 };
  [['v', bv, ev], ['r', br, er]].forEach(([s, b, e], j) => {
    const id = /^[0-9a-z]{1,6}$/.test(b) ? parseInt(b, 36) : 0; if (!id) return;
    ant['belag_' + s] = id; if (STAERKEN[st[j]]) ant['staerke_' + s] = STAERKEN[st[j]];
    if (/^[-0-9a]{5}$/.test(e)) (ant.eigen ??= {})[id] = Object.fromEntries(SCHAETZEN.flatMap((k, n) => (e[n] === '-' ? [] : [[k, parseInt(e[n], 36)]])));
  });
  return ant;
}
