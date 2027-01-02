// Nur in der Testumgebung: Umschalter zwischen den Farbentwürfen, damit man sie auf dem eigenen Gerät durchklicken kann.
// Die echte Seite bekommt diese Datei nicht. Ist die Wahl getroffen, fliegt sie wieder raus.
(() => {
  const WAHL = [['bisher', 'Bisher'], ['dunkel', 'Dunkel'], ['petrol', 'Blauer Tisch'], ['hell', 'Hell']], LEISTE = { bisher: '#46532a', dunkel: '#0c0e10', petrol: '#0b1012', hell: '#15181b' }, d = document.documentElement;
  let jetzt = 'petrol';
  try { const g = localStorage.getItem('farbentwurf'); if (g && g in LEISTE) jetzt = g; } catch { /* ohne Speicher gilt der Vorschlag */ }
  const setze = (f) => {
    jetzt = f; if (f === 'bisher') delete d.dataset.farbe; else d.dataset.farbe = f;
    try { localStorage.setItem('farbentwurf', f); } catch { /* dann eben nur für diese Seite */ }
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', LEISTE[f]);
    document.querySelectorAll('#farbwahl button').forEach((b) => b.setAttribute('aria-pressed', String(b.value === f)));
  };
  setze(jetzt);
  addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'), n = document.createElement('div');
    s.textContent = `#farbwahl{position:relative;z-index:30;display:flex;justify-content:center;gap:4px;padding:0 8px;background:#fff;color:#11181a;font:600 14px/1.2 Arial,sans-serif}
#farbwahl button{flex:0 1 auto;min-height:44px;padding:0 11px;border:0;background:none;font:inherit;color:#4a555a;cursor:pointer}#farbwahl button[aria-pressed=true]{color:#fff;background:#11181a}
body>.sprung{top:44px}body::after{top:44px}.auftakt{min-height:clamp(480px,calc(100svh - 264*var(--e) - 44px),790px)}
@media(min-width:620px){.auftakt{min-height:0;height:clamp(500px,calc(100svh - 219*var(--e) - 44px),64vw)}}@media print{#farbwahl{display:none}}`;
    n.id = 'farbwahl'; n.setAttribute('role', 'group'); n.setAttribute('aria-label', 'Farbentwurf wählen, nur in der Testumgebung');
    n.innerHTML = WAHL.map(([w, t]) => `<button type="button" value="${w}">${t}</button>`).join('');
    n.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setze(b.value); });
    document.head.append(s); document.body.prepend(n); setze(jetzt);
  });
})();
