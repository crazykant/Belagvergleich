// Beläge im Test. Den Fragebogen hält die Seite in dem Moment fest, in dem jemand „Den teste ich“ antippt. So zählt bei der
// Rückmeldung Wochen später der Fragebogen, aus dem der Vorschlag kam. Alles liegt im Browser, bis die Rückmeldung abgeschickt wird.
import { lade, sichere } from './basis.js';
import { nurSeite } from './motor.js';

const K = 'belagfinder-tests';
let T = lade(K) ?? {};
const halte = () => sichere(K, Object.keys(T).length ? T : null);
export const SEITE = { v: 'Vorhand', r: 'Rückhand' };
export const imTest = () => Object.entries(T).map(([k, t]) => { const [id, seite] = k.split('-'); return { id: +id, seite, ...t }; });
export const test = (id, seite) => T[`${id}-${seite}`];
export const vergiss = (id, seite) => { delete T[`${id}-${seite}`]; halte(); };
// Der Fragebogen, wie er jetzt gerade ausgefüllt ist
export function jetzt(seite, nachId) {
  const ant = lade('belagfinder-antworten')?.ant ?? {}, alt = ant.ohne ? null : nachId?.get(ant['belag_' + seite]);
  return { ant: nurSeite(ant, seite), vorher: alt && alt.id > 0 ? alt.id : null, ...(alt && alt.id < 0 && { vorherName: alt.voll }) };
}
export const merke = (id, seite, nachId) => { T[`${id}-${seite}`] = { ...jetzt(seite, nachId), am: new Date().toISOString().slice(0, 10) }; halte(); };
