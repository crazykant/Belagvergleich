// Startseite: Ein Ball springt einmal über den Schläger. Wer auf den Belag tippt, bekommt den nächsten genau dorthin.
// Von oben gesehen zeigt sich seine Höhe nur an Größe und Schatten. app.js lädt diese Datei erst, wenn die Seite fertig ist.
import { ruhig, spiele } from './bewegung.js';

const tisch = document.querySelector('.auftakt'), schlaeger = tisch.querySelector('.schlaeger'), bild = new Image(440, 440);
bild.src = 'bild/ball.webp'; bild.alt = '';

// Mitte und Radius des Belags und der Durchmesser des Balls, auf der Seite gemessen. Ein Belag ist gut 15 cm breit, ein Ball 4 cm.
function masse() {
  const t = tisch.getBoundingClientRect(), w = schlaeger.offsetWidth;
  return { x: t.left + schlaeger.offsetLeft + w / 2, y: t.top + scrollY + schlaeger.offsetTop + schlaeger.offsetHeight * .3676, r: w * .307, g: w * .164 };
}
// Ein Flug von a nach b, in 16 Schritten gerechnet. hoch(s) = Höhe über dem Tisch, 1 ist etwa eine Schlägerlänge
const schritte = ([ax, ay], [bx, by], hoch) => Array.from({ length: 17 }, (_, i) => { const s = i / 16; return [ax + (bx - ax) * s, ay + (by - ay) * s, hoch(s)]; });

function wirf(von, ziel, nach, g) {
  const flug = document.createElement('div'), kugel = bild.cloneNode(), schatten = document.createElement('i');
  flug.className = 'flug'; flug.ariaHidden = 'true'; flug.style.setProperty('--g', g + 'px'); flug.append(schatten, kugel); document.body.append(flug);
  const weg = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), t1 = Math.min(420, 180 + weg(von, ziel) * .45), t2 = Math.min(820, 300 + weg(ziel, nach) * .42), dauer = t1 + t2;
  const bahn = [...schritte(von, ziel, (s) => .8 * (1 - s * s)).map((p, i) => [...p, t1 * i / 16]), ...schritte(ziel, nach, (s) => 2.6 * s * (1 - s)).slice(1).map((p, i) => [...p, t1 + t2 * (i + 1) / 16])];
  const lauf = kugel.animate(bahn.map(([x, y, h, t]) => ({ offset: t / dauer, transform: `translate(${x}px,${y}px) scale(${1 + .7 * h})` })), { duration: dauer });
  schatten.animate(bahn.map(([x, y, h, t]) => ({ offset: t / dauer, transform: `translate(${x - g * (.15 + .8 * h)}px,${y + g * (.17 + h)}px) scale(${1 + .7 * h})`, opacity: .95 - .75 * h })), { duration: dauer });
  // Der Schläger gibt beim Aufprall kurz nach.
  const s = Math.sign(ziel[0] - masse().x) || 1;
  spiele(schlaeger, { translate: ['0 0', '0 3px', '0 0'], rotate: ['0deg', `${s * .7}deg`, '0deg'] }, 300, { delay: t1, composite: 'add' });
  lauf.onfinish = lauf.oncancel = () => flug.remove();
}

// Beim Laden: von rechts oben auf den freien Teil des Belags, dann nach links in Richtung Knopf hinaus
export async function begruesse() {
  await bild.decode().catch(() => {});
  if (ruhig() || document.hidden || !tisch.offsetWidth || scrollY > 120) return;
  const { x, y, r, g } = masse(), p = tisch.querySelector('.los p').getBoundingClientRect(), unter = p.right > x - r ? p.bottom + scrollY + g * .6 : 0;
  const ziel = [Math.min(x + r * .12, innerWidth - g * .75), Math.min(Math.max(y + r * .12, unter), y + r - g * .7)];
  wirf([ziel[0] + r * 1.2, ziel[1] - Math.max(r * 2, ziel[1] - scrollY + g)], ziel, [-g, ziel[1] + innerWidth * .2], g);
}
tisch.addEventListener('click', (e) => {
  if (ruhig() || e.target.closest('a,button') || !bild.complete) return;
  const { x, y, r, g } = masse(), dx = e.pageX - x, dy = e.pageY - y;
  if (Math.hypot(dx, dy) > r || document.querySelectorAll('.flug').length > 5) return;
  const w = -Math.PI / 2 + (Math.random() - .5) * 1.8, ab = w + (Math.random() < .5 ? -1 : 1) * (.7 + Math.random()), weit = innerWidth + innerHeight, p = [e.pageX, e.pageY];
  const rand = (a) => { const [c, s] = [Math.cos(a), Math.sin(a)], l = Math.min(c > 0 ? (innerWidth + g - p[0]) / c : (-g - p[0]) / c || weit, s > 0 ? (scrollY + innerHeight + g - p[1]) / s : (scrollY - g - p[1]) / s || weit); return [p[0] + c * l, p[1] + s * l]; };
  wirf(rand(w), p, rand(ab), g);
});
