// Kleine Helfer für alle Ansichten
import { flach } from './werte.js';

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export const zahl = (x) => (x == null || Number.isNaN(x) ? '–' : Number(x).toFixed(1).replace('.', ','));
export const tsd = (n) => n.toLocaleString('de-DE');
export const mehrzahl = (n, eins, viele) => `${tsd(n)} ${n === 1 ? eins : viele}`;
export const tag = (iso) => iso?.split('-').reverse().map((x) => +x).join('.') ?? '';
export const monatstag = (iso) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
// Titel im Browser-Tab, je Ansicht ein eigener
const HAUPT = document.title;
export const titel = (t) => { document.title = t ? `${t} | Belagfinder` : HAUPT; };
// Rückfrage vor allem, was etwas löscht. Der Fokus liegt auf dem harmlosen Knopf, Esc bricht ab.
export const rueckfrage = (titel, text, ja, nein) => new Promise((fertig) => {
  const d = $('dialog');
  $('dtitel').textContent = titel; $('dtext').textContent = text; $('dja').textContent = ja; $('dnein').textContent = nein; d.returnValue = '';
  d.addEventListener('close', () => fertig(d.returnValue === 'ja'), { once: true }); d.showModal();
});
// Suche ohne Rücksicht auf Akzente, Großschreibung und Satzzeichen
export { flach };
const eng = (s) => flach(s).replace(/[^a-z0-9]/g, '');

export const lade = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export const sichere = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };

// Jedes Wort der Suche muss vorkommen. "mxp" findet auch "MX-P".
export function trifft(r, suche) {
  r.such ??= [flach(r.voll), eng(r.voll)];
  const woerter = flach(suche).split(/\s+/).filter(Boolean);
  return woerter.every((w) => r.such[0].includes(w) || (eng(w).length > 1 && r.such[1].includes(eng(w)))) || (eng(suche).length > 2 && r.such[1].includes(eng(suche)));
}

// Eine Metrik mit der Skala von 0 bis 10, gleich im Bewertungsbogen und bei der eigenen Einschätzung im Finder
export const skala11 = (id, k, m, wert, was = m.was) => `<div class="wert" data-k="${k}"><div><b id="${id}-${k}">${m.name}</b><p id="${id}h-${k}">${was}</p></div><div><div class="elf" role="radiogroup" aria-labelledby="${id}-${k}" aria-describedby="${id}h-${k}">${Array.from({ length: 11 }, (_, i) => `<label><input type="radio" name="${id}-${k}" value="${i}"${wert === i ? ' checked' : ''}>${i}</label>`).join('')}</div><div class="enden"><span>${m.links}</span><span>${m.rechts}</span></div><p class="fehler" hidden>Bitte wähle hier eine Zahl.</p></div></div>`;

// Suchfeld mit Trefferliste. quelle() liefert die Beläge oder null, solange sie laden. wahl(belag oder null) wird bei jeder Auswahl gerufen.
export const suchHtml = (id, label, wert = '', platz = 'Marke oder Name') =>
  `<div class="such"><label for="${id}">${label}</label><input id="${id}" type="text" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${id}-l" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="${platz}" value="${esc(wert)}"><ul id="${id}-l" role="listbox" aria-label="Treffer" hidden></ul></div>`;

export function suchfeld(id, quelle, wahl) {
  const feld = $(id), liste = $(id + '-l');
  let treffer = [], aktiv = -1, fest = feld.value;
  const zu = () => { liste.hidden = true; aktiv = -1; feld.setAttribute('aria-expanded', 'false'); feld.removeAttribute('aria-activedescendant'); };
  const nimm = (r) => { fest = feld.value = r ? r.voll : ''; zu(); wahl(r); };
  const zeig = () => {
    const q = feld.value.trim();
    if (!q) return zu();
    const e = eng(q), rang = (r) => (eng(r.voll) === e || eng(r.name) === e ? 0 : eng(r.name).startsWith(e) || eng(r.voll).startsWith(e) ? 1 : 2);
    const alle = quelle();
    treffer = (alle ?? []).filter((r) => trifft(r, q)).sort((a, b) => rang(a) - rang(b) || b.n - a.n || a.voll.localeCompare(b.voll, 'de')).slice(0, 30);
    liste.innerHTML = treffer.map((r, i) => `<li role="option" id="${id}-${i}" data-i="${i}" aria-selected="false"><b>${esc(r.name)}</b> ${esc(r.marke)}${r.zugelassen ? '' : '<small>nicht mehr zugelassen</small>'}</li>`).join('') || `<li class="nix" role="option" aria-disabled="true">${alle ? 'Kein Belag mit diesem Namen im Register' : 'Die Beläge laden noch.'}</li>`;
    liste.hidden = false; aktiv = -1; feld.setAttribute('aria-expanded', 'true'); feld.removeAttribute('aria-activedescendant');
  };
  const geh = (n) => {
    if (liste.hidden) zeig();
    if (!treffer.length) return;
    liste.children[aktiv]?.setAttribute('aria-selected', 'false');
    aktiv = (n + treffer.length) % treffer.length;
    const el = liste.children[aktiv];
    el.setAttribute('aria-selected', 'true'); el.scrollIntoView({ block: 'nearest' }); feld.setAttribute('aria-activedescendant', el.id);
  };
  feld.addEventListener('input', () => { if (!feld.value.trim() && fest) nimm(null); else zeig(); });
  feld.addEventListener('focus', () => feld.select());
  feld.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); geh(aktiv + 1); } else if (e.key === 'ArrowUp') { e.preventDefault(); geh(aktiv < 0 ? -1 : aktiv - 1); }
    else if (e.key === 'Enter' && !liste.hidden) { e.preventDefault(); if (treffer.length) nimm(treffer[Math.max(0, aktiv)]); } else if (e.key === 'Escape') { feld.value = fest; zu(); }
  });
  liste.addEventListener('pointerdown', (e) => e.preventDefault()); // sonst schließt der Fokuswechsel die Liste vor dem Klick
  liste.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) nimm(treffer[+li.dataset.i]); });
  feld.addEventListener('blur', () => { feld.value = fest; zu(); });
}
