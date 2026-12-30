// Bewegung antwortet auf das, was jemand tut, und zeigt, was sich geändert hat. Es bewegen sich nur transform und opacity,
// Dauer 100, 150, 200 oder 300 ms. Die Regeln und Ausnahmen stehen in .ux-profile.md.
// Wer im Gerät weniger Bewegung eingestellt hat, sieht jede Änderung sofort.
const AUS = 'cubic-bezier(.16,1,.3,1)', wenig = matchMedia('(prefers-reduced-motion:reduce)');
export const ruhig = () => wenig.matches;
export const spiele = (el, bilder, dauer, mehr) => (el && !ruhig() ? el.animate(bilder, { duration: dauer, easing: AUS, ...mehr }) : null);

// Neuer Inhalt kommt aus der Richtung, in die es geht: x von rechts oder links, y von unten oder oben
export const herein = (el, x = 0, y = 0) => spiele(el, { opacity: [0, 1], transform: [`translate(${x}px,${y}px)`, 'none'] }, 200);

// Der Strich unter dem gewählten Eintrag wandert vom alten zum neuen. Gab es noch keinen, wächst er.
export const lage = (el) => el?.getBoundingClientRect();
export function wandere(a, el) {
  const b = lage(el); if (!b?.width) return;
  if (!a?.width) spiele(el, { transform: ['scaleY(0)', 'none'] }, 200, { pseudoElement: '::after' });
  else if (a.left !== b.left) spiele(el, { transform: [`translateX(${a.left - b.left}px) scaleX(${a.width / b.width})`, 'none'] }, 200, { pseudoElement: '::after' });
}

// Nadeln im Hügel laufen vom alten zum neuen Wert. So sieht man beim Belagwechsel, was mehr und was weniger wird.
// Beim ersten Mal starten sie in der Mitte.
const jede = (kasten, f) => { for (const m of kasten.querySelectorAll('.m')) m.querySelectorAll('.pin').forEach((p, i) => f(p, m.firstElementChild.dataset.e.replace(/^[vr]-/, '') + i)); };
export function nadeln(kasten) {
  const alt = new Map(); if (!ruhig()) jede(kasten, (p, k) => { const l = lage(p); if (l.width) alt.set(k, l.left); });
  return () => {
    if (ruhig()) return;
    let reihe = 0, letzte = null; const zuege = [];
    jede(kasten, (p, k) => { const l = lage(p); if (!l.width) return; if (p.parentNode !== letzte) { letzte = p.parentNode; reihe++; } const f = lage(letzte), x = (alt.get(k) ?? f.left + f.width / 2) - l.left; if (Math.abs(x) > 1) zuege.push([p, x, reihe]); });
    for (const [p, x, r] of zuege) spiele(p, { transform: [`translateX(${x}px)`, 'none'] }, 300, { delay: Math.min(200, r * 20), fill: 'backwards' });
  };
}

// Balken im Vergleich wachsen vom alten auf den neuen Wert, beim ersten Mal von links.
const jeder = (kasten, f) => kasten.querySelectorAll('.sm').forEach((m, n) => m.querySelectorAll('.bahn i').forEach((i) => f(i, m.firstElementChild.dataset.e + i.dataset.x, n)));
export function balken(kasten) {
  const alt = new Map(); if (!ruhig()) jeder(kasten, (i, k) => alt.set(k, lage(i).width));
  return () => { if (ruhig()) return; const zuege = []; jeder(kasten, (i, k, n) => { const b = lage(i).width, a = alt.get(k) ?? 0; if (b && Math.abs(a - b) > 1) zuege.push([i, a / b, n]); }); for (const [i, x, n] of zuege) spiele(i, { transform: [`scaleX(${x})`, 'none'] }, 300, { delay: Math.min(200, n * 20), fill: 'backwards' }); };
}

// Startseite: Was beim Scrollen ins Bild kommt, blendet einmal ein. Was beim Laden schon zu sehen ist, bleibt stehen.
// klasse versteckt ein Element bis dahin, wie(element, wievieltes) zeigt es.
const hoch = (el, i) => spiele(el, { opacity: [0, 1], transform: ['translateY(32px)', 'none'] }, 600, { delay: Math.min(400, i * 70), fill: 'backwards' });
export function blendeEin(liste, wie = hoch, klasse = 'ein') {
  if (ruhig()) return;
  const io = new IntersectionObserver((l) => { let i = 0; for (const { isIntersecting, target } of l) if (isIntersecting) { io.unobserve(target); target.classList.remove(klasse); wie(target, i++); } }, { rootMargin: '0px 0px -10% 0px' });
  for (const el of liste) if (el.getBoundingClientRect().top > innerHeight * .9) { el.classList.add(klasse); io.observe(el); }
}

// Beim Umsortieren gleiten die Zeilen an ihren neuen Platz. Nur was auf dem Bildschirm liegt, bewegt sich.
export function ordne(kasten, neu) {
  if (ruhig()) return neu();
  const alt = new Map([...kasten.children].map((e) => [e.dataset.id, lage(e).top])); neu();
  const zuege = [];
  for (const e of kasten.children) { const z = lage(e).top, y = alt.get(e.dataset.id); if (z > innerHeight) break; if (z > -200 && y !== z) zuege.push([e, y == null || Math.abs(y - z) > innerHeight ? null : y - z]); }
  zuege.forEach(([e, y], i) => spiele(e, y == null ? { opacity: [0, 1] } : { transform: [`translateY(${y}px)`, 'none'] }, y == null ? 200 : 300, { delay: Math.min(200, i * 20), fill: 'backwards' }));
}
