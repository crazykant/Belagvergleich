// Übersicht für den Betreiber unter #betrieb: Nachrichten, Zahlen, Fragebogen, Konten, Sicherungen. Lädt nur, wer sie öffnet.
import { api } from './anfrage.js';
import { ANLASS } from './anlass.js';
import { $, esc, lade, mehrzahl, monatstag, rueckfrage, sichere, tag, tsd } from './basis.js';
import { herein } from './bewegung.js';
import { alleFragen } from './motor.js';

const kasten = $('betrieb');
let B = null, erledigte = false, wahl = null; // wahl: [Sicherung, was damit geschehen soll]
const groesse = (b) => (b < 1e6 ? `${tsd(Math.max(1, Math.round(b / 1024)))} KB` : `${(b / 1048576).toFixed(1).replace('.', ',')} MB`);
const meld = (text = '', schlecht = false) => { const m = $('omeld'); m.className = schlecht ? 'schlecht' : ''; m.textContent = text; if (text) { herein(m, 0, -4); m.scrollIntoView({ block: 'nearest' }); } };

// Was gerade Aufmerksamkeit braucht. Ist alles in Ordnung, steht hier nichts.
function zuTun() {
  const l = [], s = B.sicherungen[0], alt = s && (Date.now() - new Date(s.am + 'T12:00:00')) / 864e5;
  if (!B.mail) l.push('Es ist noch kein Mailzugang eingetragen. Bestätigungen erscheinen deshalb auf der Seite statt im Postfach. Für die Veröffentlichung brauchst du ihn.');
  if (!s) l.push('Es gibt noch keine Sicherung. Tipp unten auf „Jetzt sichern“. Danach geschieht es jeden Sonntag von selbst.'); else if (alt > 9) l.push(`Die letzte Sicherung ist vom ${monatstag(s.am)}. Eigentlich gibt es jeden Sonntag eine.`);
  if (s?.mangel) l.push('Die letzte Sicherung ließ sich in der Probe nicht vollständig wiederherstellen. Behalt die ältere und schau in die Meldung unten.');
  if (B.register.mangel) l.push(`Der monatliche Abgleich mit der ITTF-Liste ist zuletzt gescheitert: ${B.register.mangel}`);
  return l;
}
const nachricht = (m) => `<li${m.erledigt ? ' class="weg"' : ''}><div><b>${ANLASS[m.art]?.[0] ?? m.art}${m.name ? `: ${esc(m.name)}` : ''}</b><span>${tag(m.am)}${m.mail ? `, von <a href="mailto:${encodeURIComponent(m.mail).replace('%40', '@')}?subject=${encodeURIComponent('Deine Nachricht an den Belagfinder')}">${esc(m.mail)}</a>` : ', ohne Mail-Adresse'}</span><p>${esc(m.text)}</p></div>
  <div class="knoepfe"><button type="button" class="btn zwei" data-tu="erledigt" data-id="${m.id}" data-an="${m.erledigt ? '' : 1}">${m.erledigt ? 'Wieder öffnen' : 'Erledigt'}</button><button type="button" class="text" data-tu="weg" data-id="${m.id}">Löschen</button></div></li>`;
const reihe = (name, n, max) => `<div class="ra"><span>${name}</span><span class="bal" style="--b:${max ? (n / max * 100).toFixed(1) : 0}%" aria-hidden="true"></span><span class="z">${tsd(n)}</span></div>`;

function mal() {
  const z = B.zahlen, e = (k) => B.ereignisse[k] ?? 0, tun = zuTun(), offen = B.meldungen.filter((m) => !m.erledigt), fertig = B.meldungen.filter((m) => m.erledigt);
  const besuche = B.besuche.reduce((s, t) => s + t.zahl, 0), hoch = Math.max(1, ...B.besuche.map((t) => t.zahl)), bogen = Math.max(1, e('seite:fragen'), ...alleFragen().map(([id]) => e('antwort:' + id)));
  const neu = (n) => (n ? `<small>${tsd(n)} neu seit 7 Tagen</small>` : '');
  kasten.innerHTML = `<p class="mut">Das siehst nur du. Die Zahlen zu Besuchen gelten für die letzten 30 Tage, deine eigenen Besuche zählen nicht mit.</p><p id="omeld" role="status"></p>
   ${tun.length ? `<ul class="bitte tun">${tun.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
   <dl class="zahlen"><div><dt>Besuche</dt><dd>${tsd(besuche)}</dd></div><div><dt>Konten</dt><dd>${tsd(z.konten)}${neu(z.konten_neu)}</dd></div><div><dt>Bewertungen</dt><dd>${tsd(z.bewertungen)}${neu(z.bewertungen_neu)}</dd></div><div><dt>Bewertete Beläge</dt><dd>${tsd(z.bewertet)}<small>${tsd(z.reif)} davon mit mehr als 5 Bewertungen</small></dd></div><div><dt>Rückmeldungen</dt><dd>${tsd(z.rueckmeldungen)}<small>nach einem Test</small></dd></div></dl>
   <div class="spalten"><section><h3>Nachrichten</h3>${offen.length ? `<ul class="meine post">${offen.map(nachricht).join('')}</ul>` : '<p>Keine offenen Nachrichten.</p>'}
     ${fertig.length ? `<button type="button" class="text" data-tu="alte" aria-expanded="${erledigte}">${erledigte ? 'Erledigte ausblenden' : `${mehrzahl(fertig.length, 'erledigte Nachricht', 'erledigte Nachrichten')} zeigen`}</button>${erledigte ? `<ul class="meine post">${fertig.map(nachricht).join('')}</ul>` : ''}` : ''}</section>
   <section><h3>Besuche</h3><div class="tage" id="tage" role="img" aria-label="${mehrzahl(besuche, 'Besuch', 'Besuche')} in 30 Tagen, höchstens ${tsd(hoch)} an einem Tag">${B.besuche.map((t, i) => `<i style="--h:${t.zahl / hoch * 100}%" data-i="${i}"></i>`).join('')}</div><p class="tagw"><span>${tag(B.besuche[0].tag)}</span><b id="tagw"></b><span>heute</span></p>
     <details class="rechnung"><summary>Zahlen je Tag</summary><table><thead><tr><th>Tag</th><th>Besuche</th></tr></thead><tbody>${[...B.besuche].reverse().map((t) => `<tr><td>${monatstag(t.tag)}</td><td>${tsd(t.zahl)}</td></tr>`).join('')}</tbody></table></details></section>
   <section><h3>Konten</h3>${B.konten.length ? `<ul class="meine">${B.konten.map((k) => `<li><div><b>${esc(k.name)}${k.betreiber ? ' (du)' : ''}</b><span>${esc(k.mail ?? 'altes Konto ohne Mail-Adresse')}<br>seit ${tag(k.am)}${k.bestaetigt ? '' : ', noch nicht bestätigt'}, ${mehrzahl(k.bewertungen, 'Bewertung', 'Bewertungen')}${k.zuletzt ? `, zuletzt da am ${tag(k.zuletzt)}` : ''}</span></div></li>`).join('')}</ul>` : '<p>Noch keine.</p>'}</section>
   <section><h3>Sicherungen</h3><p>Jeden Sonntag entsteht eine Kopie aller Daten und wird zur Probe einmal eingespielt. Nach fünf Wochen wird sie gelöscht. Lade ab und zu eine herunter, dann liegt eine auch bei dir.</p><div class="knoepfe"><button type="button" class="btn" data-tu="sichern">Jetzt sichern</button></div>
     ${B.sicherungen.length ? `<ul class="meine">${B.sicherungen.map((s) => `<li><div><b>${monatstag(s.am)}, ${s.um} Uhr</b><span>${mehrzahl(s.zeilen, 'Zeile', 'Zeilen')}, ${groesse(s.bytes)}, ${s.mangel ? `<span class="schlecht">Probe gescheitert: ${esc(s.mangel)}</span>` : 'Probe bestanden'}</span></div>${wahl?.[0] === s.datei ? '' : `<div class="knoepfe"><button type="button" class="btn zwei" data-tu="waehle" data-was="holen" data-datei="${esc(s.datei)}">Herunterladen</button><button type="button" class="text" data-tu="waehle" data-was="einspielen" data-datei="${esc(s.datei)}">Einspielen</button></div>`}
       ${wahl?.[0] === s.datei ? `<form class="form" novalidate><div class="such"><label for="opw">Dein Passwort</label><input id="opw" type="password" autocomplete="current-password" aria-describedby="opw-h opw-f"><small id="opw-h">${wahl[1] === 'holen' ? 'In der Datei stehen Namen und Mail-Adressen aller Mitglieder. Leg sie dort ab, wo sie sonst niemand öffnen kann.' : 'Alles, was nach dieser Sicherung dazukam, geht verloren. Vorher legt die Seite noch eine Sicherung von jetzt an.'}</small><p class="fehler" id="opw-f" hidden></p></div><div class="knoepfe"><button class="btn${wahl[1] === 'holen' ? '' : ' rot'}">${wahl[1] === 'holen' ? 'Herunterladen' : 'Sicherung einspielen'}</button><button type="button" class="text" data-tu="doch">Abbrechen</button></div></form>` : ''}</li>`).join('')}</ul>` : ''}</section>
   <section class="breit"><h3>Vom Besuch zum Ergebnis</h3><p>In so vielen Besuchen kam es vor. Fällt die Zahl von einer Frage zur nächsten deutlich, steigen dort Leute aus.</p>
     <div class="rw">${reihe('Fragebogen geöffnet', e('seite:fragen'), bogen)}${alleFragen().map(([id, f], i) => reihe(`${i + 1}. ${f}`, e('antwort:' + id), bogen)).join('')}${reihe('Jetzigen Belag angegeben', e('antwort:belag'), bogen)}${reihe('Ergebnis mit Vorschlägen gesehen', e('ergebnis'), bogen)}${reihe('„Den teste ich“ gewählt', e('test'), bogen)}</div></section>
   <section><h3>Was noch benutzt wird</h3><div class="rw">${[['Beläge verglichen', 'seite:vergleich'], ['„Bewerten“ geöffnet', 'seite:bewerten'], ['„Infos“ gelesen', 'seite:erklaerung'], ['Konto geöffnet', 'seite:konto'], ['Ergebnis geteilt', 'geteilt'], ['Über einen geteilten Link gekommen', 'link'], ['Ergebnis gedruckt', 'gedruckt']].map(([n, k]) => reihe(n, e(k), Math.max(1, besuche))).join('')}</div></section>
   <section><h3>Register und Gewichte</h3><p>Die ITTF-Liste hat den Stand ${B.register.stand ? monatstag(B.register.stand) : 'unbekannt'}${B.register.geprueft ? `, zuletzt geprüft am ${monatstag(B.register.geprueft)}` : ''}. ${B.gewichte.fassungen ? `Die Gewichte sind schon ${mehrzahl(B.gewichte.fassungen, 'Mal', 'Mal')} nachgestellt worden, zuletzt am ${monatstag(B.gewichte.am)}.` : 'Die Gewichte sind noch die vom Anfang.'}</p></section></div>`;
}

const TU = {
  async erledigt({ id, an }) { await api('betrieb/meldung', { methode: 'POST', d: { id: +id, erledigt: !!an } }); await hole(); meld(an ? 'Die Nachricht ist erledigt.' : 'Die Nachricht ist wieder offen.'); },
  async weg({ id }) { if (!(await rueckfrage('Nachricht löschen?', 'Sie lässt sich nicht zurückholen.', 'Nachricht löschen', 'Behalten'))) return; await api('betrieb/meldung', { methode: 'POST', d: { id: +id, loeschen: true } }); await hole(); meld('Die Nachricht ist gelöscht.'); },
  alte() { erledigte = !erledigte; mal(); kasten.querySelector('[data-tu=alte]').focus({ preventScroll: true }); },
  async sichern() { const s = await api('betrieb/sichern', { methode: 'POST' }); await hole(); meld(s.mangel ? `Die Sicherung ist angelegt, aber die Probe ist gescheitert: ${s.mangel}` : `Gesichert: ${mehrzahl(s.zeilen, 'Zeile', 'Zeilen')}. Die Probe ist bestanden.`, !!s.mangel); },
  waehle({ datei, was }) { wahl = [datei, was]; mal(); $('opw').focus(); },
  doch() { wahl = null; mal(); },
  async holen(datei, pw) {
    const a = await fetch('/api/betrieb/sicherung', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ datei, pw }) });
    if (!a.ok) { const j = await a.json().catch(() => ({})); throw Object.assign(new Error(j.fehler ?? 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.'), { status: a.status, feld: j.feld }); }
    const ziel = URL.createObjectURL(await a.blob()); Object.assign(document.createElement('a'), { href: ziel, download: datei }).click(); setTimeout(() => URL.revokeObjectURL(ziel), 5000);
    wahl = null; mal(); meld('Die Sicherung liegt jetzt bei deinen Downloads.');
  },
  async einspielen(datei, pw) {
    if (!(await rueckfrage(`Sicherung vom ${monatstag(B.sicherungen.find((s) => s.datei === datei).am)} einspielen?`, 'Bewertungen, Konten und Nachrichten von danach sind dann weg, und alle Mitglieder müssen sich neu anmelden, auch du.', 'Einspielen', 'Abbrechen'))) return;
    await api('betrieb/einspielen', { methode: 'POST', d: { datei, pw } }); wahl = null;
    sichere('belagfinder-angemeldet', null); kasten.innerHTML = '<p class="gross">Die Sicherung ist eingespielt. Lade die Seite neu und melde dich wieder an.</p><a class="btn" href="/">Seite neu laden</a>';
  },
};
async function tu(knopf, f) {
  if (knopf?.getAttribute('aria-busy') === 'true') return;
  knopf?.setAttribute('aria-busy', 'true'); meld();
  try { await f(); } catch (e) {
    console.error(e); const f = e.feld === 'pw' && $('opw-f');
    if (f) { f.textContent = e.message; f.hidden = false; $('opw').setAttribute('aria-invalid', 'true'); $('opw').focus(); } else if (e.status === 401 || e.status === 404) fremd(); else meld(e.message, true);
  } finally { if (knopf?.isConnected) knopf.removeAttribute('aria-busy'); }
}
kasten.addEventListener('click', (e) => { const b = e.target.closest('[data-tu]'); if (b) tu(b, () => TU[b.dataset.tu](b.dataset)); });
kasten.addEventListener('submit', (e) => { e.preventDefault(); const pw = $('opw').value, [datei, was] = wahl; if (!pw) { $('opw-f').textContent = 'Bitte gib dein Passwort ein.'; $('opw-f').hidden = false; return $('opw').focus(); } $('opw').value = ''; tu(e.submitter, () => TU[was](datei, pw)); });
// Der Tag unter dem Finger oder Zeiger
kasten.addEventListener('pointerover', (e) => { const i = e.target.closest('#tage i')?.dataset.i; if (i != null) $('tagw').textContent = `${monatstag(B.besuche[i].tag)}: ${mehrzahl(B.besuche[i].zahl, 'Besuch', 'Besuche')}`; });

const fremd = () => { B = null; kasten.innerHTML = `<p class="gross">Diese Übersicht ist nur für den Betreiber der Seite.</p><a class="btn" href="#konto">${lade('belagfinder-angemeldet') ? 'Zu deinem Konto' : 'Anmelden'}</a>`; };
async function hole() { B = await api('betrieb'); mal(); }
export async function zeig() {
  if (!B) kasten.innerHTML = '<p class="mut">Die Übersicht lädt.</p>';
  try { await hole(); } catch (e) { if (e.status === 401 || e.status === 404) fremd(); else kasten.innerHTML = `<p class="schlecht">${esc(e.message)}</p>`; }
}
