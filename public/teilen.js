// Ergebnis weitergeben: Link verschicken oder kopieren, und ein Blatt für den Ausdruck. Lädt erst, wenn ein Ergebnis zu sehen ist.
import { encode } from 'uqr';
import { $, esc } from './basis.js';

// Am Handy öffnet sich das Menü zum Teilen, am Rechner landet der Link in der Zwischenablage. Gibt zurück, was dazu zu sagen ist.
export async function teile(url, text) {
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ title: 'Belagfinder', text, url }); return { ja: true, text: '' }; } catch (e) { if (e.name === 'AbortError') return { text: '' }; }
  }
  try { await navigator.clipboard.writeText(url); return { ja: true, text: 'Der Link ist kopiert. Füg ihn ein, wo du willst.', url }; } catch { return { ja: true, text: 'Kopier diesen Link:', url }; }
}

const qr = (text) => { const { data, size } = encode(text, { ecc: 'L', border: 0 }); return `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="Code zum Einscannen, führt zu diesem Ergebnis"><path d="${data.flatMap((z, y) => z.flatMap((an, x) => (an ? [`M${x} ${y}h1v1h-1z`] : []))).join('')}"/></svg>`; };

// d: alles, was auf das Blatt soll, fertig gerechnet von app.js
export function blatt(d) {
  const kopf = (s) => `<th class="ab">Wunsch</th>${[0, 1, 2].map((i) => `<th>${s.top[i] ? i + 1 : ''}</th>`).join('')}`;
  $('blatt').innerHTML = `<div class="bk1"><b>Belagfinder</b><span>Ergebnis vom ${d.datum}<br>${d.text}</span></div>
   <div class="bseiten">${d.seiten.map((s) => `<section><h2 class="${s.k}">${s.name}</h2>${s.top.length ? `<ol>${s.top.map((t, i) => `<li><div><b>${i + 1}. ${esc(t.name)}</b> ${esc(t.marke)}<em>${t.p}</em></div><p>${t.staerke}. ${d.gegen(s)}${t.gut}.${t.ach ? ` <b>Achtung:</b> ${t.ach}.` : ''}</p></li>`).join('')}</ol>` : '<p>Für diese Seite fehlen noch Antworten.</p>'}${s.jetzt ? `<p class="bjetzt">Jetzt drauf: ${esc(s.jetzt.name)}, ${s.jetzt.p} Punkte</p>` : ''}</section>`).join('')}</div>
   <table><thead><tr><th></th>${d.seiten.map((s) => `<th colspan="4" class="ab">${s.name}</th>`).join('')}</tr><tr><th>Skala 0 bis 10</th>${d.seiten.map(kopf).join('')}</tr></thead><tbody>${d.zeilen.map(([name, ...z]) => `<tr><th>${name}</th>${z.map((s) => `<td class="ab">${s[0]}</td>${[1, 2, 3].map((i) => `<td>${s[i] ?? ''}</td>`).join('')}`).join('')}</tr>`).join('')}</tbody></table>
   <h3>${d.gast ? 'Antworten' : 'Deine Antworten'}</h3><dl>${d.antworten.map(([f, a]) => `<div><dt>${f}</dt><dd>${a}</dd></div>`).join('')}</dl>
   <div class="bfuss">${qr(d.url)}<p><b>Teste die Kandidaten, bevor du für eine ganze Saison kaufst.</b> Zwei, drei Punkte Unterschied bedeuten nichts.<br>Der Code führt zu diesem Ergebnis und rechnet immer mit den neuesten Bewertungen. Die Reihenfolge kann sich deshalb noch ändern.<br><span>${esc(d.kurz)}</span></p></div>`;
}
