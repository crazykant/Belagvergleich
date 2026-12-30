// Anmeldung über Netlify Identity und der Bewertungsbogen
import * as I from './identity.js';
import { $, esc, lade, mehrzahl, rueckfrage, sichere, zahl, suchfeld, suchHtml, tag, tsd } from './basis.js';
import { D, beiAenderung, neueWerte } from './daten.js';
import { ARTEN, GENUG, METRIKEN, bogenFuer } from './metriken.js';
import { AB_RUECKMELDUNGEN, NAMEN, URTEILE, lerne } from './motor.js';
import { SEITE, imTest, jetzt, test, vergiss } from './tests.js';

const K_VOR = 'belagfinder-vorgemerkt', PW_MIN = 10;
const NAME_HILFE = '3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt, Strich, Unterstrich. Andere sehen ihn nicht.';
const NAME_FALSCH = 'Der Benutzername braucht 3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt, Strich oder Unterstrich.';
// art: laedt, aus (Anmeldung nicht eingeschaltet), raus (anmelden oder Konto anlegen), mail (Bestätigung steht aus),
// vergessen, passwort (neues setzen), name (anderen Benutzernamen wählen), drin
// belag: der Belag im Bogen. test: Schlägerseite, wenn es um eine Rückmeldung nach dem Testen geht, sonst null
const Z = { art: 'laedt', form: 'neu', konto: null, belag: null, test: null, entwurf: lade('belagfinder-entwurf') ?? {}, mail: '', pw: '', offenMail: false };
const kasten = $('bewertung');

const meld = (text = '', schlecht = false) => { $('bmeld').className = schlecht ? 'schlecht' : ''; $('bmeld').textContent = text; };
const nachOben = () => { const y = $('btitel').getBoundingClientRect().top + scrollY - 24; if (scrollY > y) scrollTo(0, Math.max(0, y)); $('btitel').focus({ preventScroll: true }); };

async function api(weg, { methode = 'GET', d } = {}) {
  await I.refreshSession().catch(() => {});
  let a;
  try { a = await fetch('/api/' + weg, { method: methode, headers: d ? { 'Content-Type': 'application/json' } : undefined, body: d && JSON.stringify(d) }); } catch { throw new Error('Keine Verbindung. Prüf dein Netz und versuch es noch einmal.'); }
  const j = await a.json().catch(() => ({}));
  if (a.ok) return j;
  throw Object.assign(new Error(j.fehler ?? (a.status === 429 ? 'Das waren zu viele Anfragen. Warte eine Minute.' : 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.')), { status: a.status, name: j.name });
}

// Der Anmeldedienst antwortet auf Englisch.
function deutsch(e) {
  const t = e?.message ?? '';
  if (/already been registered/i.test(t)) return 'Mit dieser Mail-Adresse gibt es schon ein Konto. Melde dich an oder setz dein Passwort zurück.';
  if (/not confirmed/i.test(t)) return 'Du hast deine Mail-Adresse noch nicht bestätigt. Klick auf den Link in der Mail, dann kannst du dich anmelden.';
  if (/password invalid|invalid_grant|no user found/i.test(t)) return 'Mail-Adresse oder Passwort stimmt nicht.';
  if (/rate limit|too many/i.test(t) || e?.status === 429 || e?.cause?.status === 429) return 'Das waren zu viele Versuche. Warte 15 Minuten und schau in der Zeit in dein Postfach.';
  if (/validate email|invalid format/i.test(t)) return 'Diese Mail-Adresse stimmt nicht.';
  if (/signups not allowed|signup.*disabled/i.test(t)) return 'Neue Konten sind gerade abgeschaltet.';
  if (/token not found|expired|invalid.*token/i.test(t)) return 'Dieser Link gilt nicht mehr. Hast du ihn schon benutzt, melde dich einfach an. Sonst fordere eine neue Mail an.';
  if (/failed to fetch|networkerror|load failed/i.test(t)) return 'Keine Verbindung. Prüf dein Netz und versuch es noch einmal.';
  return 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.';
}

// ---------- Formulare
const feld = (id, label, typ, attr, hilfe = '') => {
  const ein = `<input id="${id}" type="${typ}" ${attr} aria-describedby="${id}-h ${id}-f">`;
  return `<div class="such"><label for="${id}">${label}</label>${typ === 'password' ? `<div class="pw">${ein}<button type="button" class="text" data-pw="${id}">Anzeigen</button></div>` : ein}<small id="${id}-h">${hilfe}</small><p class="fehler" id="${id}-f" hidden></p></div>`;
};
const F_MAIL = (hilfe) => feld('mail', 'Mail-Adresse', 'email', `autocomplete="email" autocapitalize="off" value="${esc(Z.mail)}"`, hilfe);
const F_PW = (neu, label = 'Passwort') => feld('pw', label, 'password', `autocomplete="${neu ? 'new' : 'current'}-password"`, neu ? `Mindestens ${PW_MIN} Zeichen.` : '');
const danach = () => { const r = D.nachId.get(Z.belag); return r ? `<p>Danach ${Z.test ? 'gibst du deine Rückmeldung zum' : 'bewertest du'} <b>${esc(r.voll)}</b>${Z.test ? ' ab' : ''}.</p>` : ''; };
const merkeOrt = () => sichere(K_VOR, Z.belag ? (Z.test ? `test/${Z.belag}-${Z.test}` : 'bewerten/' + Z.belag) : null);

const ANSICHT = {
  laedt: () => '<p class="mut">Die Anmeldung lädt.</p>',
  aus: () => '<p>Die Anmeldung ist noch nicht eingeschaltet. Sobald sie läuft, kannst du hier ein Konto anlegen und Beläge bewerten.</p>',
  raus: () => `<p>${Z.test ? 'Für eine Rückmeldung brauchst du ein Konto. So zählt jede Stimme nur einmal, und du kannst sie später ändern.' : 'Sag anderen, wie sich dein Belag spielt. Jedes Konto kann jeden Belag einmal bewerten und die Bewertung später ändern.'}</p>${danach()}
   <div class="umsch" role="group" aria-label="Konto"><button type="button" data-form="neu" aria-pressed="${Z.form === 'neu'}">Konto anlegen</button><button type="button" data-form="alt" aria-pressed="${Z.form === 'alt'}">Anmelden</button></div>
   ${Z.form === 'neu' ? `<form class="form" data-tu="registrieren" novalidate>${feld('name', 'Benutzername', 'text', 'autocomplete="username" autocapitalize="off" maxlength="20" spellcheck="false"', NAME_HILFE)}${F_MAIL('Dorthin geht der Link, mit dem du dein Konto freischaltest.')}${F_PW(true)}<button class="btn">Konto anlegen</button><small>Mail-Adresse und Passwort speichert der Anbieter Netlify. Mehr dazu im <a href="datenschutz.html">Datenschutz</a>.</small></form>`
    : `<form class="form" data-tu="anmelden" novalidate>${F_MAIL()}${F_PW(false)}<div class="knoepfe"><button class="btn">Anmelden</button><button type="button" class="text" data-tu="vergessen">Passwort vergessen</button>${Z.offenMail ? '<button type="button" class="btn zwei" data-tu="nochmal">Bestätigungsmail noch einmal schicken</button>' : ''}</div></form>`}`,
  mail: () => `<h3>Fast geschafft</h3><p>An <b>${esc(Z.mail)}</b> ist eine Mail unterwegs. Klick auf den Link darin, dann ist dein Konto freigeschaltet. Bis dahin kannst du dich nicht anmelden.</p><p>Der Absender ist no-reply@netlify.com. Kommt nichts an, schau im Spam-Ordner nach. Eine neue Mail gibt es frühestens nach 15 Minuten und höchstens dreimal am Tag.</p>
   <div class="knoepfe"><button type="button" class="btn zwei" data-tu="nochmal">Mail noch einmal schicken</button><button type="button" class="text" data-form="alt">Zur Anmeldung</button></div>`,
  vergessen: () => `<p>Du bekommst eine Mail mit einem Link. Darüber setzt du ein neues Passwort.</p><form class="form" data-tu="zuruecksetzen" novalidate>${F_MAIL()}<div class="knoepfe"><button class="btn">Mail anfordern</button><button type="button" class="text" data-form="alt">Zurück zur Anmeldung</button></div></form>`,
  passwort: () => `<h3>Neues Passwort</h3><form class="form" data-tu="neuesPasswort" novalidate>${F_PW(true, 'Neues Passwort')}<button class="btn">Passwort speichern</button></form>`,
  name: () => `<h3>Noch ein Benutzername</h3><p>${Z.konto.wunsch ? `„${esc(Z.konto.wunsch)}“ geht nicht oder ist inzwischen vergeben.` : 'Es fehlt noch dein Benutzername.'} Wähle bitte einen anderen.</p><form class="form" data-tu="benennen" novalidate>${feld('name', 'Benutzername', 'text', 'autocomplete="username" autocapitalize="off" maxlength="20" spellcheck="false"', NAME_HILFE)}<div class="knoepfe"><button class="btn">Benutzername speichern</button><button type="button" class="text" data-tu="abmelden">Abmelden</button></div></form>`,
  drin: () => {
    const r = D.nachId.get(Z.belag), k = Z.konto;
    const offen = imTest().filter((t) => D.nachId.has(t.id));
    return `${r ? (Z.test ? testbogen(r) : bogen(r)) : `<div class="form">${suchHtml('bsuche', 'Welchen Belag kennst du?', '', D.da ? 'Marke oder Name' : 'Die Beläge laden noch.')}</div><p class="mut">Bewerte nur Beläge, die du selbst gespielt hast. Andere sehen nur den Durchschnitt.</p>`}
     <h3>Deine Bewertungen</h3>${k.meine.length ? `<ul class="meine">${k.meine.map((m) => { const b = D.nachId.get(m.belag); return b ? `<li><div><b>${esc(b.voll)}</b><span>${bogenFuer(b.art).pflicht.map((x) => `${METRIKEN[x].name} ${m.werte[x]}`).join(', ')}, ${tag(m.am)}</span></div><a class="btn zwei" href="#bewerten/${b.id}" aria-label="Bewertung für ${esc(b.voll)} ändern">Ändern</a></li>` : ''; }).join('')}</ul>` : '<p>Noch keine. Such oben deinen Belag und leg los.</p>'}
     ${offen.length || k.tests.length ? `<h3>Deine Tests</h3><ul class="meine">${offen.map((t) => { const b = D.nachId.get(t.id); return `<li><div><b>${esc(b.voll)}</b><span>${SEITE[t.seite]}, im Test seit ${tag(t.am)}</span></div><a class="btn zwei" href="#test/${b.id}-${t.seite}">Rückmeldung geben</a></li>`; }).join('')}${k.tests.map((m) => { const b = D.nachId.get(m.belag); return b ? `<li><div><b>${esc(b.voll)}</b><span>${SEITE[m.seite]}, Zufriedenheit ${m.zufrieden}, ${tag(m.am)}</span></div><a class="btn zwei" href="#test/${b.id}-${m.seite}" aria-label="Rückmeldung zu ${esc(b.voll)} ändern">Ändern</a></li>` : ''; }).join('')}</ul>` : ''}
     <div class="konto"><h3>Dein Konto</h3><p>${esc(k.name)}, ${esc(k.mail)}</p><div class="knoepfe"><button type="button" class="btn zwei" data-tu="abmelden">Abmelden</button><button type="button" class="text" data-tu="kontoLoeschen">Konto löschen</button></div></div>`;
  },
};

// ---------- Bewertungsbogen
const meine = (id) => Z.konto?.meine.find((m) => m.belag === id);
function bogen(r) {
  const { pflicht, frei } = bogenFuer(r.art), schon = meine(r.id), e = (Z.entwurf[r.id] ??= { ...schon?.werte });
  const wert = (k) => { const m = METRIKEN[k]; return `<div class="wert" data-k="${k}"><div><b id="w-${k}">${m.name}</b><p id="wh-${k}">${m.was}${r.w[k] != null ? ` Bisher im Schnitt ${zahl(r.w[k])}.` : ''}</p></div><div><div class="elf" role="radiogroup" aria-labelledby="w-${k}" aria-describedby="wh-${k}">${Array.from({ length: 11 }, (_, i) => `<label><input type="radio" name="w-${k}" value="${i}"${e[k] === i ? ' checked' : ''}>${i}</label>`).join('')}</div><div class="enden"><span>${m.links}</span><span>${m.rechts}</span></div><p class="fehler" hidden>Bitte wähle hier eine Zahl.</p></div></div>`; };
  return `<form data-tu="speichern" novalidate><div class="rb"><p class="mut">${esc(r.marke)}, ${ARTEN[r.art]}${r.nr ? ', ITTF-Nummer ' + esc(r.nr) : ''}</p><p>Vergleiche mit allen Belägen, die du kennst. Bei Tempo, Spin und Kontrolle liegen moderne Beläge meist zwischen 8 und 9,5.</p></div>
   <div>${pflicht.map(wert).join('')}</div><h3 style="margin:26px 0 4px">Freiwillig</h3><p style="margin-bottom:14px">Lass weg, was du nicht einschätzen kannst. Tippst du eine Zahl noch einmal an, ist das Feld wieder leer.</p><div>${frei.map(wert).join('')}</div>
   <div class="knoepfe" style="margin-top:8px"><button class="btn">${schon ? 'Änderung speichern' : 'Bewertung speichern'}</button><a class="btn zwei" href="#bewerten">Anderen Belag wählen</a>${schon ? `<button type="button" class="text" data-tu="bewertungLoeschen">Bewertung löschen</button>` : ''}</div></form>`;
}

// ---------- Rückmeldung nach dem Testen
const kennung = () => (Z.test ? `t${Z.belag}${Z.test}` : Z.belag), entwurf = () => Z.entwurf[kennung()];
const meinTest = () => Z.konto?.tests.find((m) => m.belag === Z.belag && m.seite === Z.test);
const frage = (r) => test(r.id, Z.test) ?? (meinTest() ? null : jetzt(Z.test, D.nachId)); // Fragebogen zu diesem Test
function testbogen(r) {
  const schon = meinTest(), f = frage(r), s = SEITE[Z.test];
  if (f && !Object.keys(f.ant).length) return `<p>Für eine Rückmeldung braucht die Seite deinen Fragebogen. Nur so lernt sie, ob ihr Vorschlag zu deinen Antworten passt.</p><div class="knoepfe"><a class="btn" href="#fragen">Fragebogen ausfüllen</a></div>`;
  const e = (Z.entwurf[kennung()] ??= schon ? { z: schon.zufrieden, ...schon.urteil } : {});
  const wahl = (k, liste) => liste.map(([x, text]) => `<label><input type="radio" name="w-${k}" value="${x}"${e[k] === x ? ' checked' : ''}>${text}</label>`).join('');
  return `<form data-tu="rueckmelden" novalidate><div class="rb"><p class="mut">${esc(r.marke)}, getestet auf der ${s}</p></div>
   <div><div class="wert" data-k="z"><div><b id="w-z">Wie zufrieden bist du mit ihm?</b></div><div><div class="elf" role="radiogroup" aria-labelledby="w-z">${wahl('z', Array.from({ length: 11 }, (_, i) => [i, i]))}</div><div class="enden"><span>passt gar nicht</span><span>genau richtig</span></div><p class="fehler" hidden>Bitte wähle hier eine Zahl.</p></div></div></div>
   <h3>Was passt, was nicht?</h3><p class="mut">Lass weg, was du nicht einschätzen kannst. Tippst du eine Antwort noch einmal an, ist sie wieder leer.</p>
   <div>${Object.entries(URTEILE).map(([k, [wenig, viel]]) => `<div class="wert"><b id="w-${k}">${NAMEN[k]}</b><div class="elf drei" role="radiogroup" aria-labelledby="w-${k}">${wahl(k, [[-1, wenig], [0, 'passt'], [1, viel]])}</div><p class="fehler" hidden></p></div>`).join('')}</div>
   <div class="knoepfe" style="margin-top:22px"><button class="btn">${schon ? 'Änderung speichern' : 'Rückmeldung speichern'}</button>${schon ? '<button type="button" class="text" data-tu="testLoeschen">Rückmeldung löschen</button>' : ''}</div>
   <p class="klein" style="margin-top:14px">Gespeichert werden deine Angaben${f ? ` und dein Fragebogen für die ${s}` : ''}. Andere sehen das nicht. Ab ${AB_RUECKMELDUNGEN} Rückmeldungen stellt die Seite damit ihre Gewichte nach. Mehr dazu im <a href="datenschutz.html">Datenschutz</a>.</p></form>`;
}

function mal() {
  if (Z.art !== 'laedt') sichere('belagfinder-entwurf', Object.keys(Z.entwurf).length ? Z.entwurf : null);
  const r = Z.art === 'drin' && D.nachId.get(Z.belag);
  $('btitel').textContent = Z.art === 'passwort' ? 'Passwort ändern' : Z.art === 'vergessen' ? 'Passwort vergessen' : r ? (Z.test ? `Wie passt der ${r.name}?` : `${r.name} bewerten`) : 'Belag bewerten';
  kasten.innerHTML = ANSICHT[Z.art]();
  if ($('bsuche')) suchfeld('bsuche', () => (D.da ? D.alle.filter((r) => r.id > 0) : null), (r) => { if (r) location.hash = 'bewerten/' + r.id; });
}
const wechsle = (art, mehr = {}) => { Object.assign(Z, { art, ...mehr }); mal(); };

// ---------- Abläufe
async function holeIch() {
  try {
    const k = await api('ich');
    const vor = lade(K_VOR);
    if (k.name && Z.belag == null && vor) { const [, x, id, s] = String(vor).match(/^(?:(test|bewerten)\/)?(\d+)(?:-([vr]))?$/) ?? []; if (id) { Z.belag = +id; Z.test = x === 'test' ? s ?? 'v' : null; location.hash = x === 'test' ? `test/${id}-${Z.test}` : 'bewerten/' + id; } }
    sichere(K_VOR, null); Z.pw = '';
    wechsle(k.name ? 'drin' : 'name', { konto: k });
    return k;
  } catch (e) {
    if (e.status === 401) { await I.logout().catch(() => {}); wechsle('raus', { konto: null, form: 'alt' }); } else wechsle('raus', { konto: null, form: 'alt' });
    meld(e.status === 401 ? 'Deine Anmeldung ist abgelaufen. Melde dich bitte neu an.' : e.message, true);
    return null;
  }
}

const falsch = (id, text) => { const f = $(id + '-f'), el = $(id); f.textContent = text; f.hidden = false; el.setAttribute('aria-invalid', 'true'); return el; };
const TU = {
  async registrieren() {
    const name = $('name').value.trim(), mail = $('mail').value.trim(), pw = $('pw').value, f = [];
    if (!/^[\p{L}\p{N}][\p{L}\p{N}._-]{1,18}[\p{L}\p{N}]$/u.test(name)) f.push(falsch('name', NAME_FALSCH));
    if (!$('mail').value.trim() || !$('mail').validity.valid) f.push(falsch('mail', 'Bitte gib eine gültige Mail-Adresse ein.'));
    if (pw.length < PW_MIN) f.push(falsch('pw', `Das Passwort braucht mindestens ${PW_MIN} Zeichen.`));
    if (f.length) return f[0].focus();
    Object.assign(Z, { mail, pw });
    const n = await api('name', { methode: 'POST', d: { name } });
    if (!n.frei) return falsch('name', n.gueltig ? 'Dieser Benutzername ist schon vergeben.' : NAME_FALSCH).focus();
    const u = await I.signup(mail, pw, { benutzername: name });
    if (u.confirmedAt) { await holeIch(); return; }
    merkeOrt(); // nach dem Klick in der Mail geht es mit diesem Belag weiter
    wechsle('mail'); nachOben();
  },
  async anmelden() {
    const mail = $('mail').value.trim(), pw = $('pw').value, f = [];
    if (!mail || !$('mail').validity.valid) f.push(falsch('mail', 'Bitte gib deine Mail-Adresse ein.'));
    if (!pw) f.push(falsch('pw', 'Bitte gib dein Passwort ein.'));
    if (f.length) return f[0].focus();
    Object.assign(Z, { mail, pw });
    try { await I.login(mail, pw); } catch (e) { if (/not confirmed/i.test(e.message)) { wechsle('raus', { offenMail: true }); } throw e; }
    Z.offenMail = false;
    if (await holeIch()) { meld(); nachOben(); }
  },
  async nochmal() {
    // Für ein unbestätigtes Konto verschickt der Anmeldedienst dabei nur die Mail neu.
    await I.signup(Z.mail, Z.pw, {});
    meld('Wenn die letzte Mail älter als 15 Minuten ist, kommt gleich eine neue.');
  },
  vergessen() { Z.mail = $('mail').value.trim(); meld(); wechsle('vergessen'); $('mail').focus(); },
  async zuruecksetzen() {
    const mail = Z.mail = $('mail').value.trim();
    if (!mail || !$('mail').validity.valid) return falsch('mail', 'Bitte gib deine Mail-Adresse ein.').focus();
    // Ob es das Konto gibt, verrät die Seite nicht.
    await I.requestPasswordRecovery(mail).catch((e) => { if ((e.status ?? e.cause?.status) !== 404) throw e; });
    wechsle('raus', { form: 'alt' }); meld('Wenn es zu dieser Adresse ein Konto gibt, ist jetzt eine Mail mit einem Link unterwegs.'); nachOben();
  },
  async neuesPasswort() {
    const pw = $('pw').value;
    if (pw.length < PW_MIN) return falsch('pw', `Das Passwort braucht mindestens ${PW_MIN} Zeichen.`).focus();
    await I.updateUser({ password: pw });
    if (await holeIch()) meld('Dein neues Passwort gilt ab sofort.');
  },
  async benennen() {
    const name = $('name').value.trim();
    try { Z.konto = await api('ich', { methode: 'POST', d: { name } }); } catch (e) { if (e.status === 409 || e.status === 400) return falsch('name', e.message).focus(); throw e; }
    wechsle('drin'); meld(`Willkommen, ${name}.`); nachOben();
  },
  async speichern() {
    const r = D.nachId.get(Z.belag), e = Z.entwurf[r.id], fehlt = bogenFuer(r.art).pflicht.filter((k) => e[k] == null);
    for (const el of kasten.querySelectorAll('.wert')) el.querySelector('.fehler').hidden = !fehlt.includes(el.dataset.k);
    if (fehlt.length) { const el = kasten.querySelector(`.wert[data-k="${fehlt[0]}"]`); el.scrollIntoView({ block: 'center' }); el.querySelector('input').focus({ preventScroll: true }); return; }
    const j = await api('bewertung', { methode: 'POST', d: { belag: r.id, werte: e } });
    Z.konto.meine = j.meine; delete Z.entwurf[r.id]; Z.belag = null; history.replaceState(null, '', '#bewerten'); neueWerte(r.id, j.werte);
    mal(); meld(`Gespeichert: ${r.voll}. Der Belag hat jetzt ${mehrzahl(r.n, 'Bewertung', 'Bewertungen')}.${r.n < GENUG ? ` Ab ${GENUG} erscheint er ohne Schalter in der Liste.` : ''}`); nachOben();
  },
  async bewertungLoeschen() {
    const r = D.nachId.get(Z.belag);
    if (!(await rueckfrage(`Bewertung für ${r.voll} löschen?`, 'Deine Werte zählen dann nicht mehr im Durchschnitt.', 'Bewertung löschen', 'Bewertung behalten'))) return;
    const j = await api('bewertung?belag=' + r.id, { methode: 'DELETE' });
    Z.konto.meine = j.meine; delete Z.entwurf[r.id]; Z.belag = null; history.replaceState(null, '', '#bewerten'); neueWerte(r.id, j.werte); mal(); meld(`Deine Bewertung für ${r.voll} ist gelöscht.`); nachOben();
  },
  async rueckmelden() {
    const r = D.nachId.get(Z.belag), seite = Z.test, { z, ...urteil } = entwurf(), f = frage(r);
    if (z == null) { const el = kasten.querySelector('.wert[data-k=z]'); el.querySelector('.fehler').hidden = false; el.scrollIntoView({ block: 'center' }); return el.querySelector('input').focus({ preventScroll: true }); }
    const j = await api('rueckmeldung', { methode: 'POST', d: { belag: r.id, seite, zufrieden: z, urteil, ...(f && { antworten: f.ant, vorher: f.vorher, vorherName: f.vorherName }) } });
    fertigTest(r, seite, j); const n = j.gewichte.zahl;
    meld(`Danke, deine Rückmeldung zum ${r.name} ist gespeichert. ${n < AB_RUECKMELDUNGEN ? `Es ist Nummer ${n} von ${AB_RUECKMELDUNGEN}, ab denen die Seite ihre Gewichte nachstellt.` : `Aus ${tsd(n)} Rückmeldungen stellt die Seite jeden Montag ihre Gewichte nach.`}`); nachOben();
  },
  async testLoeschen() {
    const r = D.nachId.get(Z.belag), seite = Z.test;
    if (!(await rueckfrage(`Rückmeldung zu ${r.voll} löschen?`, 'Auch der gespeicherte Fragebogen dazu verschwindet.', 'Rückmeldung löschen', 'Rückmeldung behalten'))) return;
    fertigTest(r, seite, await api(`rueckmeldung?belag=${r.id}&seite=${seite}`, { methode: 'DELETE' })); meld(`Deine Rückmeldung zu ${r.voll} ist gelöscht.`); nachOben();
  },
  async abmelden() { await I.logout(); wechsle('raus', { konto: null, entwurf: {}, form: 'alt', pw: '' }); meld('Du bist abgemeldet.'); nachOben(); },
  async kontoLoeschen() {
    const ids = Z.konto.meine.map((m) => m.belag), tests = Z.konto.tests.length;
    if (!(await rueckfrage(`Konto „${Z.konto.name}“ löschen?`, `${ids.length ? `${ids.length === 1 ? 'Deine Bewertung verschwindet' : `Deine ${tsd(ids.length)} Bewertungen verschwinden`} auch aus den Durchschnitten. ` : ''}${tests ? `Auch ${tests === 1 ? 'deine Rückmeldung' : `deine ${tsd(tests)} Rückmeldungen`} samt Fragebogen ${tests === 1 ? 'wird' : 'werden'} gelöscht. ` : ''}Das lässt sich nicht rückgängig machen.`, 'Konto löschen', 'Konto behalten'))) return;
    await api('ich', { methode: 'DELETE' });
    await I.logout().catch(() => {});
    wechsle('raus', { konto: null, entwurf: {}, belag: null, form: 'neu', mail: '', pw: '' }); meld('Dein Konto ist gelöscht, mit allen Bewertungen und Rückmeldungen.'); nachOben();
    if (ids.length) fetch('/api/werte').then((a) => a.json()).then(({ werte }) => ids.forEach((id) => neueWerte(id, werte.find((z) => z.id === id)))).catch(() => {});
  },
};

function fertigTest(r, seite, j) {
  Z.konto.tests = j.tests; delete Z.entwurf[kennung()]; vergiss(r.id, seite); lerne(j.gewichte);
  Object.assign(Z, { belag: null, test: null }); history.replaceState(null, '', '#bewerten'); mal();
}

// Führt einen Schritt aus. Solange er läuft, ist sein Knopf gesperrt.
async function tu(name, knopf) {
  if (knopf?.getAttribute('aria-busy') === 'true') return;
  knopf?.setAttribute('aria-busy', 'true');
  try { await TU[name](knopf); } catch (e) {
    console.error(name, e);
    if (e.status === 401 && Z.art === 'drin') { merkeOrt(); wechsle('raus', { konto: null, form: 'alt' }); }
    meld(e instanceof I.AuthError ? deutsch(e) : e.message, true); $('bmeld').scrollIntoView({ block: 'nearest' });
  } finally { if (knopf?.isConnected) knopf.removeAttribute('aria-busy'); }
}

kasten.addEventListener('submit', (e) => { e.preventDefault(); meld(); tu(e.target.dataset.tu, e.submitter ?? e.target.querySelector('.btn')); });
kasten.addEventListener('click', (e) => {
  const x = e.target;
  if (x.type === 'radio') { // zweites Antippen leert das Feld
    const k = x.name.slice(2), w = entwurf();
    if (w[k] === +x.value) { x.checked = false; delete w[k]; }
    return;
  }
  const b = x.closest('button');
  if (!b || b.type === 'submit') return;
  if (b.dataset.form) { Z.mail = $('mail')?.value.trim() ?? Z.mail; meld(); wechsle('raus', { form: b.dataset.form }); }
  else if (b.dataset.pw) { const f = $(b.dataset.pw), auf = f.type === 'password'; f.type = auf ? 'text' : 'password'; b.textContent = auf ? 'Verbergen' : 'Anzeigen'; }
  else if (b.dataset.tu) tu(b.dataset.tu, b);
});
kasten.addEventListener('change', (e) => { if (e.target.type === 'radio' && e.target.checked) { entwurf()[e.target.name.slice(2)] = +e.target.value; e.target.closest('.wert').querySelector('.fehler').hidden = true; } });
kasten.addEventListener('input', (e) => { const f = $(e.target.id + '-f'); if (f && !f.hidden) { f.hidden = true; e.target.removeAttribute('aria-invalid'); } });

kasten.addEventListener('focusout', (e) => {
  const el = e.target, w = el.value?.trim();
  if (!w || !$(el.id + '-f') || el.closest('[data-tu=anmelden]')) return; // leere Felder meldet erst der Knopf
  if (el.id === 'mail' && !el.validity.valid) falsch('mail', 'Gib eine Mail-Adresse wie name@beispiel.de ein.');
  if (el.id === 'pw' && el.value.length < PW_MIN) falsch('pw', `Nimm mindestens ${PW_MIN} Zeichen.`);
  if (el.id === 'name' && !/^[\p{L}\p{N}][\p{L}\p{N}._-]{1,18}[\p{L}\p{N}]$/u.test(w)) falsch('name', NAME_FALSCH);
});
for (const art of ['click', 'change', 'submit']) kasten.addEventListener(art, () => sichere('belagfinder-entwurf', Z.entwurf));

// ---------- Schnittstelle zum Hauptprogramm
let bereit;
export const start = () => (bereit ??= (async () => {
  beiAenderung(() => { if (document.activeElement?.id === 'bsuche') document.activeElement.dispatchEvent(new Event('input')); else if (Z.art !== 'laedt' && !kasten.contains(document.activeElement)) mal(); });
  // Bestätigt jemand die Mail in einem anderen Tab, zieht dieser hier nach.
  I.onAuthChange((art) => { if (art === 'login' && Z.art === 'mail') { meld(); holeIch(); } if (art === 'logout' && Z.art === 'drin') wechsle('raus', { konto: null, form: 'alt' }); });
  mal();
  if (/_token=/.test(location.hash)) return; // übernimmt rueckkehr()
  if (await I.getUser().catch(() => null)) { await holeIch(); return; }
  try { const s = await I.getSettings(); wechsle('raus', { form: s.disableSignup ? 'alt' : 'neu' }); } catch (e) { console.warn(e); wechsle(navigator.onLine === false ? 'raus' : 'aus'); }
})());

export function zeig(id, seite = null) {
  if (Z.belag !== id || Z.test !== seite) { Z.belag = id; Z.test = seite; if (id && Z.art === 'drin') meld(); }
  if (Z.art !== 'laedt') mal();
}

// Rückkehr über einen Link aus einer Mail
export async function rueckkehr() {
  try {
    const r = await I.handleAuthCallback();
    if (r?.type === 'recovery') { wechsle('passwort'); return; }
    if (r?.user) { const k = await holeIch(); if (k) meld(k.name ? `Dein Konto ist freigeschaltet. Willkommen, ${k.name}.` : 'Deine Mail-Adresse ist bestätigt.'); return; }
    wechsle('raus');
  } catch (e) {
    console.error(e); history.replaceState(null, '', location.pathname);
    if (await I.getUser().catch(() => null)) { await holeIch(); return; } // zweiter Klick auf denselben Link, längst angemeldet
    wechsle('raus', { form: 'alt' }); meld(deutsch(e), true);
  }
}
