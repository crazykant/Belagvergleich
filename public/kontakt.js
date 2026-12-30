// Formular unter /kontakt. Es prüft wie die Registrierung mit einer Eintrittskarte, ob ein Mensch schreibt.
import { api, holeKarte, karteJetzt } from './anfrage.js';
import { ANLASS } from './anlass.js';
import { $, esc, suchfeld, suchHtml } from './basis.js';
import { alsMail } from './regeln.js';

const kasten = $('kontakt'), wahl = new URLSearchParams(location.search), K = 'belagfinder-nachricht';
let art = Object.hasOwn(ANLASS, wahl.get('anlass')) ? wahl.get('anlass') : null, belag = null, liste = null;
// Ein angefangener Text überlebt das Neuladen, aber nicht das Schließen des Tabs.
const merke = (x) => { try { x ? sessionStorage.setItem(K, x) : sessionStorage.removeItem(K); } catch {} }, gemerkt = () => { try { return sessionStorage.getItem(K) ?? ''; } catch { return ''; } };

async function belaege() {
  const d = await (await fetch('/api/register')).json();
  return d.belaege.map(([id, m, name, , , s]) => ({ id, marke: d.marken[m], name, voll: `${d.marken[m]} ${name}`, n: 0, zugelassen: !(s & 1) }));
}
function malHilfe() {
  $('text-h').textContent = art ? ANLASS[art][1] : ''; $('um').hidden = art !== 'wert';
  if (art === 'wert' && !liste) { liste = []; belaege().then((l) => { liste = l; const b = l.find((r) => r.id === Number(wahl.get('belag'))); if (b && !belag) { belag = b.id; $('wbelag').value = b.voll; } }).catch(() => { liste = null; }); }
}
function mal() {
  kasten.innerHTML = `<form class="form weitform" novalidate>
   <fieldset><legend>Worum geht es?</legend><div class="anlass">${Object.entries(ANLASS).map(([k, [t]]) => `<label><input type="radio" name="art" value="${k}"${k === art ? ' checked' : ''}>${t}</label>`).join('')}</div><p class="fehler" id="art-f" hidden></p></fieldset>
   <div id="um" hidden>${suchHtml('wbelag', 'Um welchen Belag geht es?')}</div>
   <div class="such"><label for="text">Deine Nachricht</label><small id="text-h"></small><textarea id="text" rows="7" maxlength="2000" aria-describedby="text-h text-f">${esc(gemerkt())}</textarea><p class="fehler" id="text-f" hidden></p></div>
   <div class="such"><label for="mail">Deine Mail-Adresse, freiwillig</label><input id="mail" type="email" autocomplete="email" autocapitalize="off" aria-describedby="mail-h mail-f"><small id="mail-h">Nur, wenn du eine Antwort möchtest.</small><p class="fehler" id="mail-f" hidden></p></div>
   <div class="falle" aria-hidden="true"><label>Betreff, bitte leer lassen<input id="betreff" type="text" tabindex="-1" autocomplete="off"></label></div>
   <button class="btn">Nachricht senden</button><small>Was mit deiner Nachricht passiert, steht im <a href="/datenschutz">Datenschutz</a>.</small></form><p id="stand" role="status"></p>`;
  suchfeld('wbelag', () => liste, (r) => { belag = r?.id ?? null; }); malHilfe();
}
const falsch = (id, text) => { const f = $(id + '-f'); f.textContent = text; f.hidden = false; $(id)?.setAttribute('aria-invalid', 'true'); return $(id) ?? kasten.querySelector('input[name=art]'); };
mal();

kasten.addEventListener('focusin', () => { holeKarte().catch(() => {}); }, { once: true });
kasten.addEventListener('change', (e) => { if (e.target.name === 'art') { art = e.target.value; $('art-f').hidden = true; malHilfe(); } });
kasten.addEventListener('input', (e) => { const f = $(e.target.id + '-f'); if (f) { f.hidden = true; e.target.removeAttribute('aria-invalid'); } if (e.target.id === 'text') merke(e.target.value); });
kasten.addEventListener('click', (e) => { if (e.target.dataset.neu) { art = belag = null; mal(); kasten.querySelector('input[name=art]').focus(); } });
kasten.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('text').value.trim(), mail = $('mail').value.trim(), knopf = kasten.querySelector('.btn'), f = [];
  if (knopf.getAttribute('aria-busy') === 'true') return;
  if (!art) f.push(falsch('art', 'Sag noch, worum es geht.'));
  if (text.length < 5) f.push(falsch('text', 'Schreib bitte ein paar Worte dazu.'));
  if (mail && !alsMail(mail)) f.push(falsch('mail', 'Gib eine Mail-Adresse wie name@beispiel.de ein.'));
  if (f.length) return f[0].focus();
  knopf.setAttribute('aria-busy', 'true'); $('stand').className = ''; $('stand').textContent = 'Deine Nachricht wird gesendet.';
  try {
    await api('meldung', { methode: 'POST', d: { art, belag: art === 'wert' ? belag : null, text, mail, falle: $('betreff').value, karte: await karteJetzt() } });
    merke(''); kasten.innerHTML = `<div tabindex="-1" id="danke"><h2>Danke, das ist angekommen.</h2><p>${mail ? 'Gibt es etwas zu klären, melde ich mich per Mail.' : 'Ich schaue es mir an.'}${art === 'wert' ? ' Am schnellsten ändert sich ein Wert, wenn du den Belag selbst bewertest.' : ''}</p><p><button type="button" class="btn zwei" data-neu="1">Noch eine Nachricht schreiben</button></p></div>`; $('danke').focus();
  } catch (x) {
    knopf.removeAttribute('aria-busy'); $('stand').textContent = '';
    if (x.feld && $(x.feld + '-f')) return falsch(x.feld, x.message).focus();
    $('stand').className = 'schlecht'; $('stand').textContent = x.message;
  }
});
