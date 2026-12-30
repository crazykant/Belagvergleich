// Fügt Register, Startwerte und Bewertungen der Mitglieder zusammen. Die Seite und die Funktionen auf dem Server benutzen beide diese Datei.
import { METRIKEN } from './metriken.js';

// Vergleich von Namen ohne Rücksicht auf Akzente und Großschreibung
export const flach = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');

// Startwerte sind die Grundlage. Sie zählen mit ihrer Zahl an Bewertungen, die Bewertungen der Mitglieder kommen
// auf derselben Skala dazu. z = Durchschnitte der Mitglieder, r.m = Zahl ihrer Bewertungen
export function setze(r, z) {
  r.z = z ?? null; r.m = z?.n ?? 0; r.n = r.m + (r.basis?.n ?? 0); r.w = {}; r.c = {};
  for (const k in METRIKEN) {
    const [x, c] = z?.[k] ?? [0, 0], b = r.basis?.werte[k], bn = b == null ? 0 : r.basis.n;
    if (c + bn) { r.w[k] = (x * c + (b ?? 0) * bn) / (c + bn); r.c[k] = c + bn; }
  }
}

// Ordnet die Startwerte den Belägen im Register zu. Nicht zugelassene Beläge und zweite Varianten derselben Nummer fehlen im Register.
// Sie kommen mit negativer Kennung dazu und sind nur zum Vergleichen da.
export function verteile(register, basis) {
  const alle = register.filter((r) => r.id > 0);
  for (const r of alle) r.basis = null;
  const nr = new Map(alle.flatMap((r) => r.nr.split(', ').filter(Boolean).map((n) => [n, r]))), name = new Map(alle.map((r) => [flach(r.voll), r]));
  basis.forEach((b, i) => {
    let r = [name.get(flach(`${b.marke} ${b.name}`)), nr.get(b.nr)].find((x) => x && !x.basis);
    if (!r) alle.push(r = { id: -1 - i, marke: b.marke, name: b.name, voll: `${b.marke} ${b.name}`, art: b.art ?? 'innen', nr: b.nr ?? '', zugelassen: b.zugelassen !== false, z: null, v: {} });
    r.basis = b;
  });
  for (const r of alle) setze(r, r.z);
  return alle;
}
