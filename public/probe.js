// Klebt einen Belag auf den Schläger im Foto: setzt die Bühne auf die Seite und springt ein, wenn WebGL fehlt.
import { $, esc } from './basis.js';
import { praege, schriften } from './praegung.js';
import { buehne } from './schlaeger.js';

const kasten = $('buehne');
let b, laeuft, ort = null, jetzt = null;

const blatt = (r) => r && { schluessel: r.id, zeichne: praege(r), schwamm: [1, .86, .55], noppen: { kurz: 17, lang: 14.5 }[r.art] ?? 0, glanz: r.art === 'anti' ? .05 : .16 };

// Wo der Schläger liegt, gerechnet im Kasten auf der Seite. breite = Breite des Blatts in Pixeln
function platz() {
  const w = ort.clientWidth, h = ort.clientHeight, l = parseFloat(getComputedStyle(ort).paddingLeft) || 0, i = w - l, gross = h > i;
  const breite = gross ? Math.min(i * .74, h * .62) : Math.min(i * .82, h * .82);
  return { x: l + i * .5, y: breite * .51 + (gross ? Math.max(26, (h - breite * 1.72) * .4) : h * .07), breite, winkel: 8 };
}
const lage = () => { const p = platz(), a = ort.getBoundingClientRect(), c = $('bleinwand').getBoundingClientRect(); return { ...p, x: p.x + a.left - c.left, y: p.y + a.top - c.top, ende: a.bottom - c.top }; }; // ende: Kante des Tischs in der Leinwand
function ersatz(seite, r) {
  const p = platz(), s = p.breite / 1106, st = kasten.style;
  $('bbild').src = `bild/schlaeger-${seite === 'v' ? 'rot' : 'schwarz'}.webp`;
  for (const [k, v] of Object.entries({ bb: 1800 * s, bx: p.x - 900 * s, by: p.y - 930 * s, tx: p.x - 350 * s, ty: p.y + 392 * s, tb: 760 * s })) st.setProperty('--' + k, v + 'px');
  st.setProperty('--bw', p.winkel + 'deg'); st.setProperty('--ton', seite === 'v' ? '#d4001c' : '#1d2023'); $('btext').innerHTML = r ? `${esc(r.marke)}<b>${esc(r.name)}</b>` : '';
}

// Zeigt einen Belag auf einer Seite des Schlägers. Ohne Belag bleibt das nackte Holz.
export async function zeig({ auf, seite = 'v', belag = null, sofort = false }) {
  const umzug = ort !== auf;
  if (umzug) { ort = auf; auf.append(kasten); kasten.hidden = false; }
  jetzt = { seite, belag, sofort: sofort || umzug };
  if (!b) ersatz(seite, belag);
  laeuft ??= buehne($('bleinwand'), { lage }).then((x) => { b = x; if (x) kasten.classList.add('an'); }).catch((e) => console.error('Bühne:', e));
  await laeuft;
  if (!b) return;
  if (umzug) b.groesse();
  for (let z; (z = jetzt);) { // nur der letzte Wunsch zählt, und gezeichnet wird erst mit geladenen Schriften
    if (z.belag) await schriften(z.belag);
    if (z !== jetzt) continue;
    jetzt = null; await b.wechsle({ welche: z.seite, belag: blatt(z.belag), sofort: z.sofort });
  }
}
$('bleinwand').addEventListener('webglcontextlost', (e) => { e.preventDefault(); b = null; laeuft = Promise.resolve(); kasten.classList.remove('an'); if (ort) ersatz('v', null); });
addEventListener('resize', () => { if (!b && ort) ersatz($('bbild').src.includes('rot') ? 'v' : 'r', null); });
