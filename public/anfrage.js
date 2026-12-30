// Anfragen an den eigenen Server
export async function api(weg, { methode = 'GET', d } = {}) {
  let a;
  try { a = await fetch('/api/' + weg, { method: methode, headers: d ? { 'Content-Type': 'application/json' } : undefined, body: d && JSON.stringify(d) }); } catch { throw new Error('Keine Verbindung. Prüf dein Netz und versuch es noch einmal.'); }
  const j = await a.json().catch(() => ({}));
  if (a.ok) return j;
  throw Object.assign(new Error(j.fehler ?? (a.status === 429 ? 'Das waren zu viele Anfragen. Warte eine Minute.' : 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.')), { status: a.status, feld: j.feld, offenMail: j.offenMail });
}

// Eintrittskarte statt Captcha, für neue Konten und Nachrichten. Mehr dazu in netlify/lib/karte.mts
let karte = null;
async function neueKarte() {
  const { karte: k, schwer, warte } = await api('karte', { methode: 'POST' }), ab = Date.now() + warte * 1000 + 400, text = new TextEncoder();
  for (let n = 0; ; n += 64) { // suche eine Zahl, mit der die Prüfsumme mit genug Nullen beginnt
    const h = await Promise.all(Array.from({ length: 64 }, (_, i) => crypto.subtle.digest('SHA-256', text.encode(`${k}.${n + i}`)))), i = h.findIndex((x) => Math.clz32(new DataView(x).getUint32(0)) >= schwer);
    if (i >= 0) return { text: `${k}.${n + i}`, ab, bis: ab + 6600_000 };
  }
}
export const holeKarte = () => (karte ??= neueKarte().catch((e) => { karte = null; throw e; }));
export async function karteJetzt() {
  let k = await holeKarte();
  if (Date.now() > k.bis) { karte = null; k = await holeKarte(); }
  await new Promise((f) => setTimeout(f, Math.max(0, k.ab - Date.now())));
  karte = null; return k.text; // jede Karte gilt nur einmal
}
