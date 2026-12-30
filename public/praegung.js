// Prägung am Fuß des Belags. Echte Beläge tragen Name, Marke und Zulassungsnummer erhaben in der Farbe des Gummis, nichts ist aufgedruckt.
// Gezeichnet wird eine Höhenkarte: Schwarz ist die Spielfläche, je heller, desto höher. Licht und Schatten rechnet die Bühne daraus.
// Die Markenlogos sind geschützt, deshalb stehen hier nur die Namen in freien Schriften. Jede Marke behält ihre Schrift und ihre Anordnung.
export const FELD_PRAEGUNG = [-520, 372, 520, 560];

// Schriften: Datei, Schräglage, Verhältnis von Versalhöhe zu Schriftgröße
const SCHRIFT = { breit: ['praegung-breit', .2, .7], schnell: ['praegung-schnell', .21, .7], rund: ['praegung-rund', 0, .72], schmal: ['praegung-schmal', 0, .7] };
const MARKE = { butterfly: ['breit', 1], donic: ['schnell', 0], tibhar: ['schnell', 2], andro: ['rund', 2], xiom: ['breit', 0], victas: ['rund', 0], yasaka: ['breit', 0], stiga: ['rund', 1], joola: ['schnell', 1], nittaku: ['schnell', 0], dhs: ['breit', 2], adidas: ['rund', 2] };
const stil = (marke) => MARKE[marke.toLowerCase()] ?? (([h]) => [['breit', 'schnell', 'rund'][h % 3], (h >> 2) % 3])([[...marke].reduce((h, z) => (h * 31 + z.charCodeAt(0)) >>> 0, 7)]);
const ART = { innen: 'PIMPLES IN', kurz: 'PIMPLES OUT', lang: 'LONG PIMPLES', anti: 'ANTI SPIN' };

const da = new Map();
const lade = (s) => da.get(s) ?? da.set(s, new FontFace('Praegung ' + s, `url(fonts/${SCHRIFT[s][0]}.woff2)`).load().then((f) => document.fonts.add(f)).catch(() => {})).get(s);
export const schriften = (r) => Promise.all([lade(stil(r.marke)[0]), lade('schmal')]);

export const praege = (r) => (s) => {
  const [schrift, form] = stil(r.marke), GRAT = 402;
  const grau = (h) => `rgb(${Math.round(h * 255)} 0 0)`;
  // Text mit Versalhöhe h, höchstens b breit. an: 0 links, .5 Mitte, 1 rechts. Gibt die Breite zurück.
  const text = (t, x, y, h, b, an = 0, art = schrift, hoch = .62, sperr = 0) => {
    const [, neig, vh] = SCHRIFT[art], g = h / vh; s.font = `${g}px "Praegung ${art}",Arial,sans-serif`; if ('letterSpacing' in s) s.letterSpacing = sperr * g + 'px';
    const w = s.measureText(t).width, f = Math.min(1, b / w); s.save(); s.translate(x - an * w * f, y); s.transform(1, 0, -neig, 1, 0, 0); s.scale(f < .8 ? .8 * (f / .8) : f, f < .8 ? Math.max(f, .8) : 1); s.fillStyle = grau(hoch); s.fillText(t, 0, 0); s.restore(); return w * f;
  };
  const gross = (t) => t.toLocaleUpperCase('de');
  const nummer = (x, y, b) => { const nr = r.nr?.split(', ')[0]; if (!nr) return; s.strokeStyle = grau(.5); s.lineWidth = 4.5; s.strokeRect(x, y - 58, b, 58); s.beginPath(); s.moveTo(x + b * .34, y - 58); s.lineTo(x + b * .34, y); s.stroke(); text('ITTF', x + b * .17, y - 17, 24, b * .26, .5, 'schmal', .55, .02); text(nr, x + b * .67, y - 15, 28, b * .58, .5, 'schmal', .55, .03); };
  s.textBaseline = 'alphabetic'; s.textAlign = 'left'; s.lineJoin = 'round';
  // Unter der Prägung sitzen keine Noppen, das Gummi liegt dort eine Spur höher. Der Übergang ist weich.
  const g = s.createLinearGradient(0, GRAT - 5, 0, GRAT + 5); g.addColorStop(0, grau(0)); g.addColorStop(1, grau(.15)); s.fillStyle = g; s.fillRect(-520, GRAT - 5, 1040, 200);
  const name = gross(r.name), marke = gross(r.marke), art = ART[r.art] ?? ART.innen;
  if (form === 0) { text(name, -402, 470, 54, 392); text(art, -374, 505, 17, 220, 0, 'schmal', .5, .08); text(marke, 112, 516, 36, 192, .5); nummer(228, 504, 174); }
  else if (form === 1) { text(name, -74, 467, 60, 520, .5); text(marke, -74, 516, 32, 270, .5, schrift, .55, .04); nummer(232, 518, 168); text(art, -390, 502, 17, 170, 0, 'schmal', .5, .08); }
  else { nummer(-406, 500, 176); text(name, -202, 469, 54, 500); text(art, -202, 504, 17, 220, 0, 'schmal', .5, .08); text(marke, 384, 521, 33, 236, 1); }
};
