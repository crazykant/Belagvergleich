// Frei erfundene Beläge und Spieler für die Tests der Formel. Zufall mit festem Anfang, damit jeder Lauf gleich ausgeht.
import { MEHRERE, SEITIG, alleFragen, vorbereiten } from '../public/motor.js';

export function zufall(s = 1) { const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648); return { r, ganz: (n) => Math.floor(r() * n), normal: () => { let x = 0; for (let i = 0; i < 12; i++) x += r(); return x - 6; } }; }
export function belaege(z, zahl = 40, erste = 1) {
  const um = (a, b) => a + (b - a) * z.r();
  const liste = Array.from({ length: zahl }, (_, i) => {
    const w = { t: um(8.1, 9.5), s: um(8.4, 9.6), k: um(8.3, 9.4), h: um(2, 9), o: z.r() < .7 ? um(.5, 3) : um(3, 8), g: um(7, 9), b: um(4.4, 7.6), w: um(3, 7), d: um(6, 9) };
    return { id: erste + i, voll: 'Probe ' + (erste + i), art: 'innen', zugelassen: true, n: 60, w, c: Object.fromEntries(Object.keys(w).map((k) => [k, 60])), v: {} };
  });
  vorbereiten(liste); return liste;
}
// Ein ausgefüllter Fragebogen für eine Seite, so wie ihn eine Rückmeldung speichert
export const bogen = (z, ohne = ['stoert', 'bleibt', 'umstieg']) => Object.fromEntries(alleFragen().filter(([id]) => !ohne.includes(id)).map(([id, , typ, opt]) => [id, MEHRERE[typ] ? [z.ganz(opt.length)] : z.ganz(opt.length)]));
export const seitig = (a, s = 'v') => Object.fromEntries(alleFragen().filter(([id]) => a[id] != null).map(([id, , typ]) => [SEITIG[typ] ? id + '_' + s : id, a[id]]));
