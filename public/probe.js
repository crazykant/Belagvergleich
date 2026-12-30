// Klebt einen Belag auf den Schläger im Foto: zeichnet den Aufdruck, setzt die Bühne auf die Seite und springt ein, wenn WebGL fehlt.
import { $, esc } from './basis.js';
import { buehne } from './schlaeger.js';

const SCHRIFT = '"Libre Franklin",Arial,sans-serif', kasten = $('buehne');
let b, laeuft, ort = null, jetzt = null;

// Aufdruck am Fuß des Belags: Marke und Name in Weiß, die Nummer der Zulassungsliste geprägt wie beim echten Belag
const aufdruck = (r) => (s, farbe, praegung) => {
  const X = -372, BREIT = 800, G = 148;
  s.textBaseline = 'alphabetic'; s.textAlign = 'left';
  const setz = (w, g, enge = 0) => { s.font = `${w} ${g}px ${SCHRIFT}`; if ('letterSpacing' in s) s.letterSpacing = enge * g + 'px'; };
  const passt = (zeilen) => { setz(860, G, -.035); return Math.min(...zeilen.map((t) => G * Math.min(1, BREIT / s.measureText(t).width))); };
  let zeilen = [r.name], g = passt(zeilen);
  const w = r.name.split(' ');
  if (g < 112 && w.length > 1) { // lange Namen in zwei möglichst gleich langen Zeilen
    const teil = w.slice(1).map((_, i) => { const z = [w.slice(0, i + 1).join(' '), w.slice(i + 1).join(' ')]; return { z, q: Math.min(passt(z), 126), b: Math.max(...z.map((t) => s.measureText(t).width)) }; }).sort((x, y) => y.q - x.q || x.b - y.b)[0];
    if (teil.q > g * 1.1) { g = teil.q; zeilen = teil.z; }
  }
  const y = 366 - (zeilen.length - 1) * g * .92;
  s.fillStyle = farbe; setz(860, g, -.035); zeilen.forEach((t, i) => s.fillText(t, X - g * .04, y + i * g * .92));
  setz(640, 58, -.01); s.fillText(r.marke, X, y - g * .72 - 34);
  const nr = r.nr?.split(', ')[0];
  if (nr) { setz(700, 52, .01); s.fillStyle = s.strokeStyle = praegung; s.lineWidth = 6; const b = s.measureText('Nr. ' + nr).width; s.strokeRect(X + 3, 418, b + 48, 82); s.fillText('Nr. ' + nr, X + 27, 477); }
};
const blatt = (r) => r && { schluessel: r.id, zeichne: aufdruck(r), schwamm: [1, .86, .55], noppen: { kurz: 17, lang: 14.5 }[r.art] ?? 0, glanz: r.art === 'anti' ? .05 : .16 };

// Wo der Schläger liegt, gerechnet im Kasten auf der Seite. breite = Breite des Blatts in Pixeln
function platz() {
  const w = ort.clientWidth, h = ort.clientHeight, l = parseFloat(getComputedStyle(ort).paddingLeft) || 0, i = w - l, gross = h > i;
  const breite = gross ? Math.min(i * .74, h * .62) : Math.min(i * .82, h * .9);
  return { x: l + i * .5, y: breite * .51 + (gross ? Math.max(26, (h - breite * 1.72) * .4) : h * .07), breite, winkel: 8 };
}
const lage = () => { const p = platz(), a = ort.getBoundingClientRect(), c = $('bleinwand').getBoundingClientRect(); return { ...p, x: p.x + a.left - c.left, y: p.y + a.top - c.top }; };
function ersatz(seite, r) {
  const p = platz(), s = p.breite / 1106, st = kasten.style;
  $('bbild').src = `bild/schlaeger-${seite === 'v' ? 'rot' : 'schwarz'}.webp`;
  for (const [k, v] of Object.entries({ bb: 1800 * s, bx: p.x - 900 * s, by: p.y - 930 * s, tx: p.x - 350 * s, ty: p.y + 150 * s, tb: 760 * s })) st.setProperty('--' + k, v + 'px');
  st.setProperty('--bw', p.winkel + 'deg'); $('btext').innerHTML = r ? `${esc(r.marke)}<b>${esc(r.name)}</b>` : '';
}

// Zeigt einen Belag auf einer Seite des Schlägers. Ohne Belag bleibt das nackte Holz.
export async function zeig({ auf, seite = 'v', belag = null, sofort = false }) {
  const umzug = ort !== auf;
  if (umzug) { ort = auf; auf.append(kasten); kasten.hidden = false; }
  jetzt = { seite, belag, sofort: sofort || umzug };
  if (!b) ersatz(seite, belag);
  laeuft ??= document.fonts.load(`860 100px ${SCHRIFT}`).catch(() => {}).then(() => buehne($('bleinwand'), { lage })).then((x) => { b = x; if (x) kasten.classList.add('an'); }).catch((e) => console.error('Bühne:', e));
  await laeuft;
  if (!b) return;
  if (umzug) b.groesse();
  const z = jetzt; jetzt = null; // nur der letzte Wunsch zählt
  if (z) await b.wechsle({ welche: z.seite, belag: blatt(z.belag), sofort: z.sofort });
}
$('bleinwand').addEventListener('webglcontextlost', (e) => { e.preventDefault(); b = null; laeuft = Promise.resolve(); kasten.classList.remove('an'); if (ort) ersatz('v', null); });
addEventListener('resize', () => { if (!b && ort) ersatz($('bbild').src.includes('rot') ? 'v' : 'r', null); });
