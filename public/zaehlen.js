// Zählt, was in einem Besuch vorkommt, ohne zu wissen, von wem. Es gibt keine Kennung, im Browser liegt nichts davon, und der Server
// speichert nur eine Summe je Tag und Ereignis. Geschickt wird einmal, wenn jemand die Seite verlässt oder wegwischt.
import { lade } from './basis.js';

const gesehen = new Set(['besuch']), neu = new Set(gesehen);
export const zaehle = (was) => { if (!gesehen.has(was)) { gesehen.add(was); neu.add(was); } };
function schicke() {
  if (!neu.size || lade('belagfinder-nichtzaehlen')) return; // der Betreiber zählt sich nicht selbst
  if (navigator.sendBeacon?.('/api/zaehlen', JSON.stringify({ e: [...neu] }))) neu.clear();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') schicke(); });
addEventListener('pagehide', schicke);
