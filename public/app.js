// Fragebogen, Ergebnis, Vergleich und Liste
import { $, esc, lade, mehrzahl, monatstag, sichere, skala11, suchfeld, suchHtml, titel, trifft, tsd, zahl, rueckfrage } from './basis.js';
import { AB_HUEGEL, D, beiAenderung, genug, hole, huegel } from './daten.js';
import { ARTEN, METRIKEN } from './metriken.js';
import { AB_RUECKMELDUNGEN, BEZUG, ERKLAERUNG, FRAGEN, GEWICHT, GLATT, MEHR_IST_OK, MEHRERE, MIN_AUSWAHL, MUSS, NAMEN, SCHAETZEN, SEITIG, START, STELL, alleFragen, beantwortet, felder, gelerntes, geschaetzt, kurzprofil, rangliste, rechenweg, staerke, wirkung, wort } from './motor.js';
import { SEITE, imTest, merke, test, vergiss } from './tests.js';
import { balken, blendeEin, herein, lage, nadeln, ordne, ruhig, spiele, wandere } from './bewegung.js';
import { entschluessle, verschluessle } from './link.js';
import { zaehle } from './zaehlen.js';

// Der Schläger in 3D lädt erst, wenn ihn jemand braucht.
let probe;
const holeProbe = () => (probe ??= import('./probe.js').catch((e) => { probe = null; throw e; }));
const klebe = (x) => holeProbe().then((m) => m.zeig(x)).catch((e) => console.error('Bühne:', e));

const K_ANT = 'belagfinder-antworten', K_ALLE = 'belagfinder-alle';
const LETZT = FRAGEN.length - 1, LAEDT = 'Die Beläge laden noch.';
const KENNT = new Set(['ohne', 'eigen', 'belag_v', 'belag_r', 'staerke_v', 'staerke_r', ...alleFragen().flatMap(felder)]);
const alt = lade(K_ANT);
const eigene = Object.fromEntries(Object.entries(alt?.ant ?? {}).filter(([k]) => KENNT.has(k)));
let ant = eigene, gast = null, linkFehler = false; // gast: Antworten aus einem geteilten Link. Sie gelten nur auf der Ergebnisseite und werden nie gespeichert.
let schritt = Math.min(alt?.schritt || 0, LETZT), wahl = [null, null, null], zeige = 20, sortK = null, sortR = -1, fehlt = false, handWahl = false, handSort = false;
const E = {}, offen = new Set();
const ist = (k, i) => (Array.isArray(ant[k]) ? ant[k].includes(i) : ant[k] === i);
const roh = (r, k) => r.w[k];
const OBER = (r) => (r.v.o == null ? null : r.w.o < 3.5 ? 'griffig' : r.w.o < 6.2 ? 'leicht klebrig' : 'klebrig');

// ---------- Fragen
const kn = (k, i, attr, inh, label) => `<button type="button" data-k="${k}" data-i="${i}" ${attr} aria-pressed="${ist(k, i)}"${label ? ` aria-label="${label}"` : ''}>${inh}</button>`;
const block = (id, q, zus, inh) => `<div class="frage" role="group" aria-labelledby="q-${id}"><h3 id="q-${id}">${q}${zus ? `<small>${zus}</small>` : ''}</h3>${inh}</div>`;
function frage([id, q, ty, opt, zus]) {
  const me = MEHRERE[ty] ? ' data-m="1"' : '';
  if (ty === 'k') return block(id, q, zus, `<div class="skala">${opt.map((o, i) => kn(id, i, '', o[0])).join('')}</div>`);
  if (!SEITIG[ty]) return block(id, q, zus, `<div class="reihen">${opt.map((o, i) => kn(id, i, 'class="zeile punkt"' + me, `<span>${o[0]}</span><i></i>`)).join('')}</div>`);
  return block(id, q, zus, `<div class="reihen"><div class="zeile seitig sk" aria-hidden="true"><span></span><span>Vorhand</span><span>Rückhand</span></div>${opt.map((o, i) => `<div class="zeile seitig"><button type="button" class="beide" data-b="${id}" data-i="${i}"${me} aria-label="Beide Seiten: ${o[0]}">${o[0]}</button>${['v', 'r'].map((s) => kn(id + '_' + s, i, `class="punkt ${s}"` + me, '<i></i>', SEITE[s] + ': ' + o[0])).join('')}</div>`).join('')}</div>`);
}
// Der Belag, den der Spieler auf einer Seite spielt, auch wenn er noch keine Werte hat. Ohne Vergleich gibt es keinen.
const jetziger = (s) => (ant.ohne ? null : D.nachId.get(ant['belag_' + s]) ?? null);
const meiner = (r) => r === jetziger('v') || r === jetziger('r');
const ausruestung = () => block('belag', 'Was spielst du gerade?', 'Damit vergleicht der Finder, wenn du sagst, was stört und was bleiben soll. Es geht auch ohne.', `<div class="skala zwei">${['Mit meinem Belag', 'Ohne Vergleich'].map((t, i) => `<button type="button" data-ohne="${i}" aria-pressed="${!!ant.ohne === !!i}">${t}</button>`).join('')}</div>${ant.ohne ? '<p class="dazu">Jede Eigenschaft startet neutral bei 0, und nur deine Antworten schieben sie nach oben oder unten. Die drei Fragen zu deinem jetzigen Belag fallen weg.</p>'
  : `<div class="ausr">${['v', 'r'].map((s) => `<div>${suchHtml('belag_' + s, SEITE[s], jetziger(s)?.voll ?? '', D.da ? 'Marke oder Name' : LAEDT)}<label for="staerke_${s}">Schwamm<select id="staerke_${s}"><option value="">keine Angabe</option>${['1,5 mm', '1,8 mm', '2,0 mm', '2,1 mm bis max'].map((x) => `<option${ant['staerke_' + s] === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label></div>`).join('')}</div><div id="schaetzen"></div>`}`);
// Hat der jetzige Belag zu wenig Bewertungen, schätzt der Spieler ihn hier selbst ein.
const fertigText = (r) => (geschaetzt(ant.eigen?.[r.id]) ? `<b>Reicht.</b> Der Finder vergleicht jetzt mit deinen Zahlen. ${r.id > 0 ? `<button type="button" class="text" data-abgeben="${r.id}">Auch als Bewertung abgeben</button>` : ''}` : 'Tempo, Spin und Kontrolle brauchst du mindestens. Bis dahin rechnet der Finder ohne Vergleich.');
function malSchaetzen() {
  if (!$('schaetzen')) return;
  const beide = ['v', 'r'].map(jetziger), l = [...new Set(beide)].filter((r) => r && r.art === 'innen' && !genug(r)), noppe = ['v', 'r'].filter((s) => jetziger(s) && jetziger(s).art !== 'innen');
  $('schaetzen').innerHTML = noppe.map((s) => `<p class="dazu">${SEITE[s]}: ${esc(jetziger(s).name)} hat keine Noppen innen. Der Finder schlägt nur solche Beläge vor und startet auf dieser Seite deshalb ohne Vergleich.</p>`).join('')
    + l.map((r) => `<div class="schaetz" data-r="${r.id}"><h4>Wie spielt sich dein ${esc(r.name)}?</h4><p>${r.n ? `Er hat hier erst ${mehrzahl(r.n, 'Bewertung', 'Bewertungen')}.` : 'Zu ihm gibt es hier noch keine Werte.'} Schätz ihn selbst ein, dann hat der Finder einen Vergleich. Bei Tempo, Spin und Kontrolle liegen moderne Beläge meist zwischen 8 und 9,5.</p><div>${SCHAETZEN.map((k, i) => skala11('e' + r.id, k, METRIKEN[k], ant.eigen?.[r.id]?.[k], (i < MUSS ? '' : 'Freiwillig. ') + METRIKEN[k].was)).join('')}</div><p class="dazu" role="status">${fertigText(r)}</p></div>`).join('');
}
const zaehlbar = (i) => [...FRAGEN[i][2].filter((q) => !MEHRERE[q[2]] && !(ant.ohne && BEZUG[q[0]])).flatMap(felder), ...(i === LETZT && !ant.ohne ? ['belag_v', 'belag_r'] : [])];
const fertig = (i) => zaehlbar(i).filter((k) => ant[k] != null).length;

function malFragen() {
  const [, t, qs] = FRAGEN[schritt];
  $('titel').textContent = t; $('hinweis').hidden = !qs.some((q) => SEITIG[q[2]]);
  $('stufen').innerHTML = FRAGEN.map((b, i) => `<button type="button" data-n="${i}"${i === schritt ? ' aria-current="step"' : ''}>${b[0]}</button>`).join('');
  $('fragenliste').innerHTML = (schritt === LETZT ? ausruestung() : '') + qs.filter((q) => !(ant.ohne && BEZUG[q[0]])).map(frage).join('');
  if (schritt === LETZT && !ant.ohne) { malSchaetzen(); for (const s of ['v', 'r']) suchfeld('belag_' + s, () => (D.da ? D.alle : null), (r) => { if (r) { ant['belag_' + s] = r.id; zaehle('antwort:belag'); } else delete ant['belag_' + s]; stand(); malSchaetzen(); }); }
  $('zur').hidden = !schritt; $('vor').textContent = schritt === LETZT ? 'Ergebnis ansehen' : 'Weiter zu ' + FRAGEN[schritt + 1][0];
}

// ---------- Rechnen und Tisch belegen
function rechne() {
  for (const s of ['v', 'r']) {
    const e = E[s] = rangliste(D.bewertet, ant, s, jetziger(s)); if ((e.leer = !beantwortet(ant, s))) e.top = []; // ohne Antwort keine Empfehlung und keine Punkte
    const t = e.top[0];
    e.pkt = new Map(e.genug && !e.leer ? [...e.alle, ...(e.akt ? [e.akt] : [])].map((x) => [x.r.id, x.p]) : []);
    const el = $('b' + s), neu = `${SEITE[s]} bisher<b>${e.leer ? 'noch offen' : t ? esc(t.r.voll) : kurzprofil(e.p).join(', ')}</b>`;
    if (el.dataset.t !== neu) { const erst = !el.dataset.t; el.dataset.t = neu; el.innerHTML = neu; if (!erst) herein(el.lastChild, 0, 8); }
  }
  const nichts = E.v.leer && E.r.leer, z = $('zwischen'); if (z.hidden !== nichts) { z.hidden = nichts; if (!nichts) herein(z, 0, 8); }
  let b = 0, g = 0;
  [...$('stufen').children].forEach((el, i) => { const f = fertig(i), n = zaehlbar(i).length; b += f; g += n; el.style.setProperty('--p', f / n); el.setAttribute('aria-label', `${FRAGEN[i][0]}, ${f} von ${n} beantwortet`); });
  $('zaehler').textContent = `${b} von ${g} Antworten. Überspringen ist erlaubt.`;
  $('etitel').textContent = nichts ? 'Noch kein Vorschlag' : E.v.genug ? 'Deine Beläge' : 'Das sollte dein Belag können'; $('etitel').className = E.v.genug && !nichts ? 'nurleser' : 'mittel'; $('darunter').hidden = nichts;
  E.text = (b < g / 2 ? `Vorläufig, erst ${b} von ${g} Antworten.${gast ? '' : ` <a href="#fragen">Fragebogen ${b ? 'fortsetzen' : 'starten'}</a>`}` : `Aus ${b} von ${g} Antworten.`) + (E.v.genug && b >= g / 2 ? ' Zwei, drei Punkte Unterschied bedeuten nichts.' : '');
}
const stand = () => { sichere(K_ANT, { ant: eigene, schritt }); nummer = { v: 0, r: 0 }; rechne(); };

// ---------- Zahlenzeile: Name mit Erklärung, Werte, Streifen mit allen bewerteten Belägen
const ZUS = {
  p: 'Wie nah der Belag an deinem Wunschprofil liegt, von 0 bis 100. Zwei, drei Punkte Unterschied bedeuten nichts.', q: 'Dasselbe, gerechnet mit den Antworten zu deiner Rückhand.',
  n: 'So viele Spieler haben den Belag hier bewertet. Unter 20 können sich die Werte noch deutlich verschieben.',
  nr: 'Nummer auf der Zulassungsliste der ITTF. „Ohne“ heißt: zugelassen, aber älter als das Nummernsystem. „Entfallen“ heißt: nicht mehr auf der Liste, im Punktspiel also nicht erlaubt.',
  mm: 'Dicker Schwamm ist schneller, dünner verzeiht mehr. Der Vorschlag folgt aus deinem Tempo und deinen Fehlern.',
};
function erkl(k) {
  if (ZUS[k]) return ZUS[k];
  const e = ERKLAERUNG[k], q = D.M[k];
  return `${e.was} <b>Hoch:</b> ${e.hoch} <b>Niedrig:</b> ${e.tief}${q?.zahl > 1 ? ` <span class="mut">Hier von ${zahl(q.lo)} bis ${zahl(q.hi)}, Mitte ${zahl(q.mitte)}.</span>` : ''}`;
}
const knopf = (id, name) => `<button type="button" class="mn" data-e="${id}" aria-expanded="${offen.has(id)}">${name}<i aria-hidden="true">?</i></button>`;
const text = (id, k) => `<p class="erkl"${offen.has(id) ? '' : ' hidden'}>${erkl(k)}</p>`;
const zeile = (id, k, name, werte) => `<div class="m">${knopf(id, name)}${werte.map((w) => `<span class="z">${w}</span>`).join('')}${text(id, k)}</div>`;

// Wo ein Wert unter allen bewerteten Belägen liegt, in Worten: [mehr, weniger]
const RANG = { t: ['schneller als', 'langsamer als'], h: ['härter als', 'weicher als'], o: ['klebriger als', 'weniger klebrig als'] };
function rang(k, x) {
  const w = D.M[k].werte, n = w.length, unter = w.filter((y) => y < x - .049).length, ueber = w.filter((y) => y > x + .049).length, [viel, c] = unter >= ueber ? [0, unter] : [1, ueber];
  if (x == null || n < 3) return '';
  if (c < n * .6) return 'im Mittelfeld';
  return `${(RANG[k] ?? ['höher als bei', 'niedriger als bei'])[viel]} ${n < 20 ? `${c} von ${n} Belägen` : `${Math.min(9, Math.floor(10 * c / n))} von 10 Belägen`}`;
}
// Ergebnis: alle Beläge als Hügel, darin die Nadeln für Vorschlag und jetzigen Belag, unten der Wunsch als heller Streifen
function berg(id, k, name, nadeln, zone, klein) {
  const q = D.M[k], x = nadeln[0][1];
  if (!(q?.zahl > 1)) return zeile(id, k, name, [zahl(x)]);
  const von = Math.min(97, q.pos(zone[0])), bis = Math.max(von + 3, Math.min(100, q.pos(zone[1])));
  return `<div class="m bm">${knopf(id, name)}<span class="z">${zahl(x)}</span><span class="lage">${rang(k, x)}</span>
   <div class="berg" aria-hidden="true"><svg viewBox="0 0 100 40" preserveAspectRatio="none"><path d="${huegel(k)}"/></svg><i class="zone" style="left:${von.toFixed(1)}%;width:${(bis - von).toFixed(1)}%"></i>${nadeln.map(([c, y]) => (y == null ? '' : `<i class="pin ${c}" style="left:${q.pos(y).toFixed(1)}%"></i>`)).join('')}</div><span class="dazu2">${klein}</span>${text(id, k)}</div>`;
}
// Vergleich: je Belag ein Balken vom niedrigsten bis zum höchsten Wert aller Beläge, der helle Block ist der Wunsch
function streifen(id, k, name, werte, q, ziel) {
  if (!(q?.zahl > 1)) return zeile(id, k, name, werte.map(([, r, x]) => zahl(x)));
  return `<div class="m sm">${knopf(id, name)}<span class="soll">${ziel ? `Wunsch ${MEHR_IST_OK[k] ? 'ab' : 'um'} ${zahl(ziel)}` : ''}</span>
   <div class="bahnen">${werte.map(([c, r, x]) => `<span class="bahn"><i class="${c}" data-x="${c}" style="width:${x == null ? 0 : q.pos(x).toFixed(1)}%"></i></span><b><span class="nurleser">${esc(r.name)} </span>${q.ganz ? x ?? '–' : zahl(x)}</b>`).join('')}${ziel ? `<span class="marken" aria-hidden="true"><i style="left:${q.pos(ziel).toFixed(1)}%"></i></span>` : ''}</div>${text(id, k)}</div>`;
}

// ---------- Ergebnis
const VERGL = { f: ['verzeiht mehr Fehler', 'verzeiht weniger Fehler'], t: ['schneller', 'langsamer'], s: ['mehr Spin', 'weniger Spin'], h: ['härterer Schwamm', 'weicherer Schwamm'], o: ['klebriger und damit anfälliger für fremden Schnitt', 'weniger klebrig und damit unempfindlicher gegen fremden Schnitt'], b: ['höherer Ballbogen', 'flacherer Ballbogen'], w: ['schwerer', 'leichter'], d: ['haltbarer', 'kürzer haltbar'] };
const PRO = { k: 'viel Kontrolle', f: 'verzeiht Fehler', g: 'gut dosierbar', s: 'viel Spin', t: 'passendes Tempo', h: 'passende Härte', o: 'passende Oberfläche', b: 'passender Ballbogen' };
function gruende(r, p) {
  const a = p.akt, gut = [], ach = [];
  if (a) for (const k in VERGL) {
    if (r.v[k] == null || a.v[k] == null) continue;
    const q = r.v[k] - a.v[k];
    if (Math.abs(q) < (k === 'f' ? .05 : .13)) continue;
    const besser = Math.abs(r.v[k] - p.ziel[k]) <= Math.abs(a.v[k] - p.ziel[k]) || (MEHR_IST_OK[k] && q > 0);
    (besser ? gut : ach).push([Math.abs(q) * p.gew[k], VERGL[k][q > 0 ? 0 : 1]]);
  } else for (const k in PRO) {
    if (r.v[k] == null) continue;
    const q = r.v[k] - p.ziel[k];
    if (Math.abs(q) < .15 || (MEHR_IST_OK[k] && q > 0)) gut.push([p.gew[k], PRO[k]]); else ach.push([Math.abs(q) * p.gew[k], (k === 'f' ? 'verzeiht weniger Fehler' : NAMEN[k] + (q > 0 ? ' höher' : ' niedriger')) + ' als gewünscht']);
  }
  const f = (x) => x.sort((m, n) => n[0] - m[0]).slice(0, 3).map((x) => x[1]).join(', ');
  return [f(gut) || 'sehr ähnlich', f(ach)];
}
// Solange zu wenige Beläge bewertet sind, steht hier das Wunschprofil in Worten.
function malWunsch() {
  const p = { v: E.v.p, r: E.r.p }, W = (k, name, f) => zeile('w-' + k, k, name, ['v', 'r'].map(f));
  return `<div class="worte"><div class="tk"><span></span><span><i class="mk v"></i>Vorhand</span><span><i class="mk r"></i>Rückhand</span></div>
  ${['f', 'k', 's', 't', 'h', 'o', 'b'].map((k) => W(k, NAMEN[k], (s) => (E[s].leer ? '–' : wort(p[s], k)))).join('')}${W('mm', 'Schwammstärke', (s) => (E[s].leer ? '–' : staerke(p[s])))}</div>
  <p class="klein stufe">${E.text}</p><div class="zuwenig"><p>${!D.da ? (fehlt ? 'Das Register ist gerade nicht erreichbar, deshalb gibt es nur dein Wunschprofil.' : LAEDT) : `Mit diesem Profil kannst du im Laden gezielt fragen. Konkrete Beläge schlägt die Seite vor, sobald ${MIN_AUSWAHL} Beläge mehr als 5 Bewertungen haben. ${E.v.zahl ? `Bisher ${E.v.zahl === 1 ? 'ist es einer' : 'sind es ' + E.v.zahl}.` : 'Bisher ist es keiner.'}`}</p><a class="btn" href="#bewerten">Belag bewerten</a></div>`;
}
// Drei Vorschläge je Seite. Wer einen antippt, sieht auf dem Schläger den Belagwechsel.
let seite = 'v', nummer = { v: 0, r: 0 }, begruesst = false;
const kandidat = () => E[seite].top[Math.min(nummer[seite], E[seite].top.length - 1)];
const malGast = () => (gast ? `<div class="bitte geteilt"><p><b>Geteiltes Ergebnis.</b> „Du“ meint hier die Person, von der du den Link hast.</p><p>${Object.keys(eigene).length ? '<a href="#ergebnis">Zu deinem Ergebnis</a> ' : ''}<a href="#fragen">Fragebogen selbst ausfüllen</a></p></div>`
  : linkFehler ? '<p class="bitte">Der Link ist unvollständig oder gehört zu einer älteren Fassung des Fragebogens. Lass ihn dir noch einmal schicken.</p>' : '');
function malErg() {
  if (E.v.leer && E.r.leer) {
    $('erg').innerHTML = `${malGast()}${malTests()}<p class="gross">Beantworte mindestens eine Frage, dann schlägt dir der Finder passende Beläge vor. Je mehr Antworten, desto besser passt der Vorschlag.</p><div class="knoepfe"><a class="btn" href="#fragen">Fragebogen starten</a><a class="text" href="#vergleich">Beläge vergleichen</a></div>`;
    klebe({ auf: $('platz-erg'), belag: jetziger('v') });
  } else if (!E.v.genug) { $('erg').innerHTML = malGast() + malWunsch(); $('werte').innerHTML = $('weg').innerHTML = ''; klebe({ auf: $('platz-erg') }); }
  else {
    $('erg').innerHTML = `${malGast()}${malTests()}<div class="seitenwahl" role="group" aria-label="Schlägerseite">${['v', 'r'].map((x) => `<button type="button" data-seite="${x}">${SEITE[x]}</button>`).join('')}</div><div class="kopfz" aria-hidden="true"><span>Passt am besten</span><span>Punkte</span></div><div class="kand" id="kand"></div><p class="klein stufe">${E.text}</p><p class="nurleser" role="status" id="ansage"></p><div class="detail" id="detail"></div>`;
    malSeite(); if (!gast) zaehle('ergebnis');
    if (!teilen) setTimeout(() => holeTeilen().catch(() => {}), 2500); // damit auch der Druck über das Menü des Browsers das Blatt findet
  }
  const h = ['Teste die Kandidaten, bevor du für eine ganze Saison kaufst.', 'Ändere nur eine Sache auf einmal, also Belag oder Schwammstärke. Sonst weißt du nicht, was geholfen hat.'];
  for (const s of ['v', 'r']) {
    const r = jetziger(s);
    if (!ant.ohne && (ant['stoert_' + s] || []).includes(0) && ant['staerke_' + s] && !/1,/.test(ant['staerke_' + s])) h.push(`${SEITE[s]}: Du spielst ${ant['staerke_' + s]}. Derselbe Belag in 1,8 mm ist meist langsamer und leichter zu kontrollieren.`);
    if (r && !r.zugelassen) h.push(`${SEITE[s]}: ${esc(r.voll)} steht nicht mehr auf der ITTF-Liste und ist im Punktspiel nicht erlaubt.`);
  }
  if (ant.beine === 0 || ant.zurueck === 0) h.push('Ein Teil deiner Fehler entsteht durch die Stellung zum Ball. Das fängt kein Belag vollständig auf.');
  if (ant.fremd_v === 0 || ant.fremd_r === 0) h.push('Dich stört fremder Schnitt: Meide klebrige Beläge, sie nehmen ihn stärker an.');
  $('hinweise').innerHTML = h.map((x) => `<li>${x}</li>`).join('');
}

function malSeite(von = 0) {
  const e = E[seite];
  $('kand').className = 'kand ' + seite;
  $('kand').innerHTML = e.top.map(({ r, p }, i) => `<button type="button" class="k" data-n="${i}"><span><b>${esc(r.name)}</b>${esc(r.marke)}</span><em>${p}</em></button>`).join('') || (e.leer ? gast ? `<p>Zur ${SEITE[seite]} enthält der Link keine Antworten.</p>` : `<p>Zu deiner ${SEITE[seite]} fehlt noch eine Antwort. Danach stehen hier drei Vorschläge.</p><a class="btn" href="#fragen">Fragebogen fortsetzen</a>` : '<p>Für diese Seite passt noch kein zugelassener Belag.</p>');
  $('erg').querySelector('.kopfz').hidden = !e.top.length; $('erg').querySelector('.stufe').hidden = e.leer;
  malKandidat();
  if (von) for (const el of [$('kand'), $('detail'), $('werte'), $('weg')]) herein(el, von);
}
// In schmalen Spalten soll „G-1“ nicht am Bindestrich zerfallen.
const knapp = (name) => esc(name).replace(/(^|\s)(\S{1,3}-\S{1,3})(?!\S)/g, '$1<span class="nw">$2</span>');
function malKandidat() {
  const e = E[seite], p = e.p, a = p.akt, t = kandidat();
  for (const b of $('erg').querySelectorAll('[data-seite]')) b.setAttribute('aria-pressed', b.dataset.seite === seite);
  [...$('kand').children].forEach((b, i) => b.matches('button') && b.setAttribute('aria-pressed', e.top[i] === t));
  if (!t) { for (const x of ['detail', 'werte', 'weg']) $(x).innerHTML = ''; return klebe({ auf: $('platz-erg'), seite }); }
  const r = t.r, j = jetziger(seite), [g, x] = gruende(r, p), roz = (k) => D.skala[k](p.ziel[k]), breit = (k) => D.skala[k](.65) - D.skala[k](.5), o = OBER(r), laufe = nadeln($('werte'));
  $('detail').innerHTML = `${j && !a && j.art === 'innen' && !gast ? `<p class="bitte">Zu deinem ${esc(j.name)} fehlen noch Werte. <a href="#fragen" data-schaetzen>Schätz ihn kurz ein</a>, dann vergleicht der Finder damit.</p>` : ''}<p><b>${a ? 'Gegenüber ' + esc(a.name) : 'Dafür spricht'}:</b> ${g}.</p>${x ? `<p><b>Achtung:</b> ${x}.</p>` : ''}
    <p>Nimm ihn mit ${staerke(p, r)} Schwamm.${o ? ` Die Oberfläche ist ${o}.` : ''}</p>
    ${malTestknopf(r)}`;
  const wunsch = (k) => `${MEHR_IST_OK[k] ? 'ab' : 'um'} ${zahl(roz(k))}`;
  $('werte').innerHTML = `<h3>So spielt er sich</h3><div class="tab"><p class="schild"><span><i class="mk ${seite}"></i>${knapp(r.name)}</span>${a ? `<span><i class="mk j"></i>${knapp(a.name)}</span>` : ''}<span><i class="mk w"></i>dein Wunsch</span><span><i class="mk alle"></i>alle Beläge</span></p>
    ${['f', 'k', 's', 't', 'h', 'o'].map((k) => berg(seite + '-' + k, k, NAMEN[k], [[seite, roh(r, k)], ...(a ? [['j', roh(a, k)]] : [])], [roz(k) - (MEHR_IST_OK[k] ? 0 : breit(k)), MEHR_IST_OK[k] ? 1e3 : roz(k) + breit(k)], `<span><i class="mk w"></i>${wunsch(k)}</span>${a ? `<span><i class="mk j"></i>${zahl(roh(a, k))}</span>` : ''}`)).join('')}</div>
    <p class="klein" style="margin-top:14px">${D.M.t.zahl < AB_HUEGEL ? 'Jeder graue Strich ist ein bewerteter Belag.' : `Wo der Hügel hoch ist, liegen die meisten der ${tsd(D.M.t.zahl)} bewerteten Beläge.`} ${mehrzahl(r.n, 'Bewertung', 'Bewertungen')} zu diesem Belag${r.nr ? ', ITTF-Nummer ' + esc(r.nr) : ''}.${a?.eigen ? ` Die Werte für ${esc(a.name)} hast du selbst geschätzt.` : ''}</p>`;
  $('weg').innerHTML = `${malRechenweg(r, p)}
    ${e.akt ? `<p>Dein ${esc(a.name)} kommt auf ${e.akt.p} Punkte.${e.top[0].p - e.akt.p < 4 ? ' Ein Wechsel bringt hier rechnerisch wenig. Ein frisches Exemplar, vielleicht mit dünnerem Schwamm, ist eine echte Alternative.' : ''}${a.zugelassen ? '' : ' Er steht nicht mehr auf der ITTF-Liste und ist im Punktspiel nicht erlaubt.'}</p>` : ''}`;
  laufe();
  // Beim ersten Mal klebt noch der alte Belag drauf und wird vor den Augen des Spielers gewechselt.
  if (!begruesst) { begruesst = true; klebe({ auf: $('platz-erg'), seite, belag: a, sofort: true }).then(() => setTimeout(() => ort()[0] === 'ergebnis' && E[seite].genug && klebe({ auf: $('platz-erg'), seite, belag: kandidat()?.r }), 550)); }
  else setTimeout(() => klebe({ auf: $('platz-erg'), seite, belag: kandidat()?.r }), 150); // erst antwortet die Liste, dann bekommt der Schläger die Rechenzeit
}
// ---------- Rechenweg: dieselben Zahlen, mit denen motor.js rechnet
const zw = (x) => Math.abs(x).toFixed(2).replace('.', ','), wert = (x) => (x < 0 ? '−' : '') + zw(x), plus = (x) => (x < 0 ? '−' : '+') + zw(x);
let wegAuf = false;
const REGEL = {
  bleibt: (x, n) => `Das soll so bleiben, deshalb zählt dein ${n} zu ${STELL.anteil * 100}\u00a0%: ${wert(x)}.`,
  mindestens: (x, n) => `Hier stört dich dein ${n}, also mindestens ${wert(x)}.`, hoechstens: (x, n) => `Hier stört dich dein ${n}, also höchstens ${wert(x)}.`,
};
function herleitung(z, w, r, p) {
  const { a } = z, s = p.spur[a], n = p.akt && esc(p.akt.name), st = p.spur[a].regeln, mehr = MEHR_IST_OK[a] && z.wert > p.ziel[a], roh = z.wert - p.ziel[a];
  const teile = [`${wert(s.grund)}${s.e ? '' : ` (ein Fünftel vom Grundgewicht, weil keine Antwort dazu passt)`}`, s.zuschlag ? `${wert(s.zuschlag)} aus den Antworten` : '', ...st.map(([x]) => (x === 'bleibt' ? `${wert(STELL.bleibt)}, weil es so bleiben soll` : `${wert(STELL.stoert)}, weil es dich stört`))].filter(Boolean);
  return `<h4>Wunsch</h4><ul class="wirk"><li><span>Start${s.start !== START[a] ? ', aus Rückmeldungen angepasst' : ''}</span><b>${wert(s.start)}</b></li>${s.antworten.map(([f, t, x]) => `<li><span><small>${f}</small>${t}</span><b>${plus(x)}</b></li>`).join('')}</ul>
    <p>${s.antworten.length ? `Zusammen ${plus(s.d)}. Das schiebt den Wunsch auf ${wert(s.aus)}.` : 'Keine deiner Antworten ändert etwas daran.'}${st.map(([x, y]) => ' ' + REGEL[x](y, n)).join('')} Auf der Skala bis 10 sind das ${zahl(D.skala[a](p.ziel[a]))}.</p>
    <h4>Wichtigkeit</h4><p>${teile.length > 1 || s.faktor !== 1 ? `${teile.join(' + ')}${s.faktor !== 1 ? `, mal ${wert(s.faktor)} aus Rückmeldungen` : ''} = ${wert(p.gew[a])}` : teile[0]}</p>
    <h4>Abzug</h4><p>Der Belag liegt bei ${wert(z.wert)}, dein Wunsch bei ${wert(p.ziel[a])}. ${mehr ? `Mehr als gewünscht schadet kaum, deshalb zählt der Abstand von ${zw(roh)} nur zu ${STELL.mehr * 100}\u00a0%. ` : ''}${wert(p.gew[a])} · ${Math.abs(z.q).toFixed(3).replace('.', ',')}² = ${z.ab.toFixed(3).replace('.', ',')}. Das sind ${Math.round(w.s ? z.ab / w.s * 100 : 0)}\u00a0% des ganzen Abzugs.</p>`;
}
function malRechenweg(r, p) {
  const w = rechenweg(r, p), z1 = (x) => (x < .05 ? '0' : '−' + zahl(x)), max = Math.max(...w.zeilen.map((z) => z.punkte), w.umPunkte, .1);
  let nr = 0; const reihe = (id, name, x, text) => { const k = 'r-' + id, auf = offen.has(k); return `<div class="ra" style="--i:${nr++}"><button type="button" class="mn" data-e="${k}" aria-expanded="${auf}">${name}<i aria-hidden="true">?</i></button><span class="bal" style="--b:${(x / max * 100).toFixed(1)}%" aria-hidden="true"></span><span class="z">${z1(x)}</span><div class="erkl"${auf ? '' : ' hidden'}>${text}</div></div>`; };
  return `<details class="rechnung ${seite}" id="rechnung"${wegAuf ? ' open' : ''}><summary>So entstehen die ${w.p} Punkte</summary>
    <p>100 Punkte wären genau dein Wunsch. Jede Abweichung kostet etwas, bei wichtigen Eigenschaften mehr. Tippe eine Zeile an, dann siehst du die Rechnung.</p>
    <div class="rw">${w.zeilen.sort((x, y) => y.punkte - x.punkte).map((z) => reihe(z.a, NAMEN[z.a], z.punkte, herleitung(z, w, r, p))).join('')}${w.um ? reihe('um', 'Umgewöhnung', w.umPunkte, `<p>Du willst dich wenig umgewöhnen. Deshalb kostet jeder Unterschied zu deinem ${esc(p.akt.name)} bei Tempo, Spin, Härte und Klebrigkeit extra, mit Stärke ${zahl(p.halten)}.</p>`) : ''}</div>
    <p class="rs"><span>100 − ${zahl(w.abzug)} = ${zahl(100 - w.abzug)}</span><b>${w.p} Punkte</b></p>
    <p class="klein">Punkte = 100 · (1 − √(Summe G · q² ÷ Summe G)) = 100 · (1 − √(${w.s.toFixed(3).replace('.', ',')} ÷ ${wert(w.g)})). G ist die Wichtigkeit, q der Abstand auf einer Skala von 0 bis 1. <a href="#erklaerung">Alle Regeln</a></p></details>`;
}
// ---------- Testen: Der Vorschlag wird festgehalten, die Rückmeldung kommt nach ein paar Trainings.
const malTests = () => (gast ? [] : imTest()).map((t) => { const r = D.nachId.get(t.id); return r ? `<p class="imtest"><span>Im Test: <b>${esc(r.name)}</b>, ${SEITE[t.seite]}</span><a href="#test/${t.id}-${t.seite}">Rückmeldung geben</a></p>` : ''; }).join('');
function malTestknopf(r) {
  const t = r.id > 0 && test(r.id, seite), vgl = `<button type="button" class="btn zwei" data-v="${seite}">Alle drei vergleichen</button>`;
  if (r.id < 0 || gast) return `<div class="knoepfe">${vgl}</div>`; // steht nicht im Register oder gehört zu einem fremden Fragebogen: dazu lässt sich nichts speichern
  if (!t) return `<div class="knoepfe"><button type="button" class="btn" data-test="an">Den teste ich</button>${vgl}</div><p class="klein" style="margin-top:14px">Dann merkt sich die Seite deinen Fragebogen und fragt später, wie er passt.</p>`;
  return `<div class="knoepfe"><a class="btn" href="#test/${r.id}-${seite}">Rückmeldung geben</a>${vgl}<button type="button" class="text" data-test="aus">Doch nicht testen</button></div><p class="klein" style="margin-top:14px">Im Test seit ${monatstag(t.am)}. Spiel ihn ein paar Trainings lang, dann sag, wie er passt.</p>`;
}
function waehle(n) {
  const e = E[seite]; if (!e.genug || !e.top.length) return;
  nummer[seite] = (n + e.top.length) % e.top.length; malKandidat();
  const t = kandidat(); $('ansage').textContent = `Auf dem Schläger: ${t.r.voll}, ${t.p} Punkte`;
}

// ---------- Ergebnis teilen und drucken. Der Link trägt die Antworten in sich, gespeichert wird dafür nichts.
let teilen;
const holeTeilen = () => (teilen?.da ? Promise.resolve(teilen.da) : (teilen ??= { weg: import('./teilen.js').then((m) => (teilen.da = m)).catch((e) => { teilen = null; throw e; }) }).weg);
const meinLink = () => `${location.origin}/#ergebnis/${verschluessle(ant)}`;
const spitze = () => ['v', 'r'].filter((s) => E[s].top[0]).map((s) => `${SEITE[s]} ${E[s].top[0].r.voll} (${E[s].top[0].p} Punkte)`).join(', ');
function leihe(code) {
  const neu = code ? entschluessle(code) : null, fremd = neu && Object.keys(neu).length && verschluessle(neu) !== verschluessle(eigene) ? neu : null;
  linkFehler = !!code && !(neu && Object.keys(neu).length);
  if (code && !fremd) history.replaceState(null, '', '#ergebnis'); // kaputt oder der eigene
  if (!fremd && !gast) return;
  gast = fremd; ant = gast ?? eigene; nummer = { v: 0, r: 0 }; begruesst = false; malFragen(); rechne(); if (gast) zaehle('link');
}
// Alles, was auf das Blatt für den Drucker soll
function blattDaten() {
  const antworten = alleFragen().filter(([id]) => !(ant.ohne && BEZUG[id])).flatMap(([id, f, ty, opt]) => {
    const t = (k) => (ant[k] == null ? '' : [].concat(ant[k]).map((i) => opt[i][0]).join(', '));
    if (!SEITIG[ty]) return t(id) ? [[f, t(id)]] : [];
    const v = t(id + '_v'), r = t(id + '_r');
    return v || r ? [[f, v === r ? `beide Seiten: ${v}` : [v && 'Vorhand: ' + v, r && 'Rückhand: ' + r].filter(Boolean).join('; ')]] : [];
  });
  return {
    gast: !!gast, datum: monatstag(new Date().toLocaleDateString('sv')), text: $('zaehler').textContent.split('.')[0], url: meinLink(), kurz: location.host, antworten,
    gegen: (s) => (s.akt ? `Gegenüber ${esc(s.akt)}: ` : 'Dafür spricht: '),
    seiten: ['v', 'r'].map((s) => { const e = E[s]; return { k: s, name: SEITE[s], akt: e.p.akt?.name, jetzt: e.akt && { name: e.akt.r.voll, p: e.akt.p }, top: e.top.map(({ r, p }) => { const [gut, ach] = gruende(r, e.p); return { name: r.name, marke: r.marke, p, staerke: staerke(e.p, r), gut, ach }; }) }; }),
    zeilen: ['f', 'k', 's', 't', 'h', 'o', 'g', 'b'].map((k) => [NAMEN[k], ...['v', 'r'].map((s) => [E[s].leer ? '–' : `${MEHR_IST_OK[k] ? 'ab' : 'um'} ${zahl(D.skala[k](E[s].p.ziel[k]))}`, ...E[s].top.map(({ r }) => zahl(roh(r, k)))])]),
  };
}
const druckbar = () => tab === 'ergebnis' && E.v.genug && !(E.v.leer && E.r.leer);
addEventListener('beforeprint', () => { if (!druckbar() || !teilen?.da) return; teilen.da.blatt(blattDaten()); document.body.classList.add('druck'); zaehle('gedruckt'); });
addEventListener('afterprint', () => { document.body.classList.remove('druck'); $('blatt').textContent = ''; });
$('drucken').onclick = async () => { try { await holeTeilen(); } catch { $('tmeld').textContent = 'Der Ausdruck lässt sich gerade nicht laden. Versuch es gleich noch einmal.'; return; } print(); };
$('teilen').onclick = async () => {
  const url = meinLink(); let e;
  try { e = await (await holeTeilen()).teile(url, `${gast ? 'Ein' : 'Mein'} Ergebnis im Belagfinder: ${spitze()}`); } catch { e = { ja: true, text: 'Kopier diesen Link:', url }; }
  if (e.ja) zaehle('geteilt');
  $('tmeld').innerHTML = e.text ? `<p>${e.text}</p>${e.url ? `<input type="text" readonly value="${esc(e.url)}" aria-label="Link zum Ergebnis">` : ''}` : ''; if (e.text) herein($('tmeld'), 0, -4);
};
$('tmeld').addEventListener('focusin', (e) => e.target.select?.());

// ---------- Vergleich
let wunschSeite = 'v'; // zu welcher Schlägerseite der helle Block gehört
// Beläge ohne Zulassung stehen nur zur Wahl, wenn der Spieler sie gerade spielt.
const sichtbar = (r) => r.n > 0 && r.zugelassen && ($('alle').checked || genug(r));
const belagVon = (id) => { const r = D.nachId.get(id); return !r || !(r.zugelassen || meiner(r)) ? null : ['v', 'r'].map((s) => E[s].p.akt).find((a) => a?.id === id) ?? r; };
function gruppen(akt) {
  const g = {};
  for (const r of D.alle) if (sichtbar(r) || r.id === akt || (meiner(r) && belagVon(r.id).n + !!belagVon(r.id).eigen)) (g[r.marke] ??= []).push(r);
  return Object.keys(g).sort((a, b) => a.localeCompare(b, 'de')).map((m) => `<optgroup label="${esc(m)}">${g[m].map((r) => `<option value="${r.id}"${r.id === akt ? ' selected' : ''}>${esc(r.name)}${meiner(r) ? ' (dein Belag)' : ''}</option>`).join('')}</optgroup>`).join('');
}
function malDuell() {
  const da = D.bewertet.filter(sichtbar);
  $('falschwert').hidden = $('alleerk').hidden = !da.length && !wahl.some(Boolean);
  if ($('alleerk').hidden) { $('duell').innerHTML = `<p>${!D.da ? (fehlt ? 'Das Register ist gerade nicht erreichbar. Lade die Seite in ein paar Minuten neu.' : LAEDT) : D.bewertet.length ? 'Noch hat kein Belag mehr als 5 Bewertungen. Mit dem Schalter unten vergleichst du auch die übrigen.' : 'Zum Vergleichen fehlen noch Bewertungen. Such unten deinen Belag und gib die erste ab.'}</p>${D.da && !D.bewertet.length ? '<a class="btn" href="#bewerten">Ersten Belag bewerten</a>' : ''}`; return; }
  if (!wahl.some(Boolean) || !handWahl) { // Vorbelegt sind der beste Vorschlag und der jetzige Belag, ohne Antworten die am häufigsten bewerteten
    const l = [E.v.top[0]?.r, E.v.p.akt, E.v.top[1]?.r, ...[...da].sort((a, b) => b.n - a.n)].filter(Boolean).map((r) => r.id); wahl = [...new Set(l)].slice(0, 2); while (wahl.length < 3) wahl.push(null);
  }
  $('falschwert').href = '/kontakt?anlass=wert' + (wahl[0] > 0 ? '&belag=' + wahl[0] : '');
  const d = wahl.map(belagVon), kl = ['a', 'b', 'c'], arten = d.filter(Boolean).map((r) => r.art), glatt = arten.includes('innen'), mat = arten.some((a) => a !== 'innen');
  const metr = [...GLATT.filter((k) => glatt || !'fogb'.includes(k)), ...(mat ? ['x', 'u'] : [])];
  const da2 = d.flatMap((r, i) => (r ? [[kl[i], r]] : [])), n = da2.length, W = (id, k, name, f) => zeile('d-' + id, k, name, da2.map(([c, r]) => `<i class="mk ${c}"></i>${f(r)}`)), P = { zahl: 2, ganz: true, pos: (x) => x };
  if (E[wunschSeite].leer) wunschSeite = E.v.leer ? 'r' : 'v';
  const e = E[wunschSeite], mitWunsch = !e.leer && glatt, S = (k) => streifen('d-' + k, k, NAMEN[k], da2.map(([c, r]) => [c, r, roh(r, k)]), D.M[k], mitWunsch && e.p.ziel[k] != null ? D.skala[k](e.p.ziel[k]) : null);
  const laufe = balken($('duell'));
  $('duell').style.setProperty('--sp', Math.max(1, n)); $('duell').style.setProperty('--zs', da2.map(() => 'var(--s)').join(' '));
  $('duell').innerHTML = `<div class="dg">${d.map((r, i) => `<div class="slot ${kl[i]}${r ? '' : ' leer'}">${r ? `${esc(r.marke)}<b>${knapp(r.name)}</b>${r.eigen ? 'selbst geschätzt' : ''}` : `${['Ersten', 'Zweiten', 'Dritten'][i]} Belag dazunehmen`}<select id="slot${i}" aria-label="${['Erster', 'Zweiter', 'Dritter'][i]} Belag"><option value="">kein Belag</option>${gruppen(r?.id)}</select></div>`).join('')}
    <div class="schild lesart">${D.M.k.zahl > 1 ? `<span>Die Balken reichen vom niedrigsten bis zum höchsten Wert der ${tsd(D.M.t.zahl)} bewerteten Beläge${['v', 'r'].some((s) => E[s].pkt.size && da2.some(([, r]) => E[s].pkt.has(r.id))) ? ', bei den Punkten von 0 bis 100' : ''}.</span>` : ''}${mitWunsch ? `<span><i class="mk w"></i>dein Wunsch${E.v.leer || E.r.leer ? ` für die ${SEITE[wunschSeite]}` : ` für die <span class="wer2" role="group" aria-label="Wunsch für">${['v', 'r'].map((x) => `<button type="button" data-wunsch="${x}" aria-pressed="${x === wunschSeite}">${SEITE[x]}</button>`).join('')}</span>`}</span>` : ''}</div>`
    + ['v', 'r'].filter((s) => E[s].pkt.size && da2.some(([, r]) => E[s].pkt.has(r.id))).map((s) => streifen('d-p' + s, s === 'v' ? 'p' : 'q', `Passt zur ${SEITE[s]}`, da2.map(([c, r]) => [c, r, E[s].pkt.get(r.id) ?? null]), P)).join('')
    + metr.map(S).join('') + W('n', 'n', 'Bewertungen', (r) => tsd(r.n))
    + W('nr', 'nr', 'ITTF-Nummer', (r) => `<span class="klein">${r.zugelassen ? esc(r.nr || 'ohne') : 'entfallen'}</span>`) + '</div>';
  laufe();
}

// ---------- Liste
const SPALTEN = { glatt: [['f', 'Verzeiht'], ['k', 'Kontrolle'], ['s', 'Spin'], ['t', 'Tempo'], ['h', 'Härte'], ['o', 'Klebrig']], material: [['k', 'Kontrolle'], ['s', 'Spin'], ['t', 'Tempo'], ['x', 'Störung'], ['u', 'Umkehr'], ['h', 'Härte']] };
const spalten = () => SPALTEN[['', 'innen'].includes($('art').value) ? 'glatt' : 'material'];
const AUF = { h: 1, name: 1 };
function malListe() {
  const q = $('q').value.trim(), m = $('marke').value, k = $('art').value, an = $('alle').checked, sp = spalten();
  const wahlen = [...(sp === SPALTEN.glatt ? [E.v.pkt.size && ['pv', 'Punkte Vorhand'], E.r.pkt.size && ['pr', 'Punkte Rückhand']].filter(Boolean) : []), ['n', 'Zahl der Bewertungen'], ['name', 'Name'], ...sp.map(([x]) => [x, NAMEN[x]])];
  if (!handSort || !wahlen.some(([x]) => x === sortK)) { sortK = wahlen[0][0]; sortR = AUF[sortK] || -1; }
  $('sort').innerHTML = wahlen.map(([x, n]) => `<option value="${x}"${x === sortK ? ' selected' : ''}>${n}</option>`).join('');
  const wert = (r) => (sortK === 'pv' ? E.v.pkt.get(r.id) : sortK === 'pr' ? E.r.pkt.get(r.id) : sortK === 'n' ? r.n : roh(r, sortK));
  const p = D.frei.filter((r) => (!q || trifft(r, q)) && (!m || r.marke === m) && (!k || r.art === k)), l = p.filter((r) => an || genug(r));
  l.sort((a, b) => {
    if (sortK === 'name') return (a.voll.localeCompare(b.voll, 'de')) * sortR;
    const x = wert(a) ?? NaN, y = wert(b) ?? NaN;
    return Number.isNaN(x) || Number.isNaN(y) ? Number.isNaN(x) - Number.isNaN(y) || b.n - a.n || a.voll.localeCompare(b.voll, 'de') : (x - y) * sortR || b.n - a.n || a.voll.localeCompare(b.voll, 'de');
  });
  const mitWerten = l.some((r) => r.n);
  $('lk').hidden = !mitWerten; $('lk').dataset.r = sortR;
  $('lk').innerHTML = '<span></span>' + sp.map(([x, n]) => `<button type="button" data-s="${x}" aria-pressed="${sortK === x}">${n}</button>`).join('');
  $('anz').textContent = !D.da ? '' : an || l.length === p.length ? mehrzahl(l.length, 'Belag', 'Beläge') : `${tsd(l.length)} gezeigt, ${tsd(p.length - l.length)} weitere im Register`;
  $('liste').innerHTML = l.slice(0, zeige).map((r) => {
    if (!r.n) return `<div class="bz roh" data-id="${r.id}"><div class="bn"><b>${esc(r.name)}</b><span>${esc(r.marke)}, ${ARTEN[r.art]}${r.vorlaeufig ? ' (ungeprüft)' : ''}${r.nr ? ', Nr. ' + esc(r.nr) : ''}</span></div><a class="btn zwei" href="#bewerten/${r.id}" aria-label="${esc(r.voll)} bewerten">Bewerten</a></div>`;
    const g = wahl.includes(r.id), pk = E.v.pkt.has(r.id) || E.r.pkt.has(r.id) ? `<span>${[['VH', 'v'], ['RH', 'r']].filter(([, s]) => E[s].pkt.has(r.id)).map(([n, s]) => `${n} ${E[s].pkt.get(r.id)}`).join(', ')} Punkte</span>` : r.art === 'innen' ? '' : `<span>${ARTEN[r.art]}</span>`;
    return `<div class="bz" data-id="${r.id}"><div class="bn"><b>${esc(r.name)}</b><span>${esc(r.marke)}, ${mehrzahl(r.n, 'Bewertung', 'Bewertungen')}${r.basis && r.m ? `, ${tsd(r.m)} von Mitgliedern` : ''}</span>${pk}</div>${sp.map(([x, n]) => { const w = roh(r, x), M = D.M[x]; return `<span class="hz" style="--w:${w == null ? 0 : Math.round(6 + (M.pos(w) / 100) * 38)}%"><span><span class="vs">${n} </span>${zahl(w)}</span></span>`; }).join('')}<div class="bk"><button type="button" class="btn zwei" data-w="${r.id}" aria-pressed="${g}" aria-label="${g ? 'Gewählt' : 'Vergleichen'}: ${esc(r.voll)}">${g ? 'Gewählt' : 'Vergleichen'}</button>${r.id > 0 ? `<a class="btn zwei" href="#bewerten/${r.id}" aria-label="${esc(r.voll)} bewerten">Bewerten</a>` : ''}</div></div>`;
  }).join('') || (!D.da ? `${fehlt ? '' : '<div class="skelett" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'}<p class="leer2">${fehlt ? 'Das Register ist gerade nicht erreichbar. Lade die Seite in ein paar Minuten neu.' : LAEDT}</p>`
    : p.length ? `<div class="leer2"><p>${D.frei.some(genug) ? 'Von diesen Belägen hat noch keiner mehr als 5 Bewertungen.' : 'Noch hat kein Belag mehr als 5 Bewertungen.'}</p><button type="button" class="btn" data-alle="1">${p.length === 1 ? 'Den einen Treffer' : `Alle ${tsd(p.length)} ${q || m || k ? 'Treffer' : 'Beläge'}`} zeigen</button></div>`
    : '<div class="leer2"><p>Kein Belag passt zu diesen Filtern.</p><div class="knoepfe"><button type="button" class="btn zwei" data-ruecksetzen="1">Filter zurücksetzen</button><a class="text" href="/kontakt?anlass=belag">Fehlt ein Belag? Schreib mir.</a></div></div>');
  $('mehr').hidden = l.length <= zeige; $('mehr').textContent = `Weitere ${Math.min(40, l.length - zeige)} zeigen`;
}

// ---------- Erklärung
function malErklaerung() {
  malBasis();
  const alle = D.alle.filter((r) => r.id > 0), gel = alle.filter((r) => r.zugelassen), zz = (k) => tsd(gel.filter((r) => r.art === k).length);
  $('regtext').textContent = !D.da ? (fehlt ? 'Das Register ist gerade nicht erreichbar.' : LAEDT) : `${tsd(gel.length)} zugelassene Beläge von ${new Set(gel.map((r) => r.marke)).size} Marken: ${zz('innen')} mit Noppen innen, ${zz('kurz')} mit kurzen oder mittleren Noppen, ${zz('lang')} mit langen Noppen und ${zz('anti')} Anti. Stand der Liste: ${monatstag(D.stand)}, zuletzt geprüft am ${monatstag(D.geprueft)}. Bewertet ${D.M.t.zahl === 1 ? 'ist' : 'sind'} bisher ${D.M.t.zahl ? tsd(D.M.t.zahl) : 'keine'}.`;
  const g = gelerntes(), gel2 = Object.keys(g.faktor).length > 0;
  $('gewichte').innerHTML = `<div class="gz gk${gel2 ? ' vier' : ''}"><span></span><span>Start</span><span>Gewicht</span>${gel2 ? '<span>Faktor</span>' : ''}</div>` + GLATT.map((k) => `<div class="gz${gel2 ? ' vier' : ''}"><span>${NAMEN[k]}</span><b>${wert(g.start[k] ?? START[k])}</b><b>${wert(GEWICHT[k])}</b>${gel2 ? `<b>${wert(g.faktor[k] ?? 1)}</b>` : ''}</div>`).join('');
  $('lernstand').textContent = `Startwerte und Gewichte sind Erfahrungswerte. Wer einen Vorschlag getestet hat, sagt danach, wie gut er passt. Ab ${AB_RUECKMELDUNGEN} Rückmeldungen stellt die Seite die Zahlen jeden Montag nach, höchstens um ein Zehntel je Runde. ${g.fassung ? `Diese Fassung ist vom ${monatstag(g.am)} und beruht auf ${mehrzahl(g.zahl, 'Rückmeldung', 'Rückmeldungen')}.` : `Bisher ${g.zahl === 1 ? 'ist es eine' : g.zahl ? `sind es ${tsd(g.zahl)}` : 'gibt es keine'}.`}`;
  let nr = 0;
  $('wirkungen').innerHTML = alleFragen().map(([id, f, , opt]) => `<h4>${++nr}. ${f}</h4><ul class="wirk">${opt.map((o, i) => `<li><span>${o[0]}</span><small>${wirkung(id, i, o)}</small></li>`).join('')}</ul>`).join('');
  if (D.dttb) $('dttb').href = `https://www.tischtennis.de/fileadmin/documents/Satzungen_Ordnungen/Zulassung/${D.dttb}_LARC.pdf`;
  $('glossar').innerHTML = ['f', ...Object.keys(METRIKEN)].map((k) => { const e = ERKLAERUNG[k], q = D.M[k]; return `<div class="g"><h3>${NAMEN[k]}</h3><div><p>${e.was}</p>${q.zahl > 1 ? `<p class="mut">Hier von ${zahl(q.lo)} bis ${zahl(q.hi)}, die Mitte liegt bei ${zahl(q.mitte)}.</p>` : k === 'x' || k === 'u' ? '<p class="mut">Nur bei Noppen und Anti.</p>' : ''}</div><p><b>Hoch:</b> ${e.hoch}</p><p><b>Niedrig:</b> ${e.tief}</p></div>`; }).join('');
}

// ---------- Startseite
const punkteReihe = (n) => `<span class="pips" aria-hidden="true">${Array.from({ length: 6 }, (_, i) => `<i${i < n ? ' class="an"' : ''}></i>`).join('')}</span>`;
let stimmenDa = false;
function malStart() {
  $('cta').textContent = Object.keys(ant).length ? 'Fragebogen fortsetzen' : 'Fragebogen starten';
  if (!$('ssuche')) { $('srufsuche').innerHTML = suchHtml('ssuche', 'Dein Belag', '', 'z. B. Tenergy 05'); suchfeld('ssuche', () => (D.da ? D.alle.filter((r) => r.id > 0) : null), (r) => { if (r) location.hash = 'bewerten/' + r.id; }); }
  if (!D.da) return;
  const fast = D.frei.filter((r) => r.id > 0 && r.m && !genug(r)).sort((x, y) => y.n - x.n).slice(0, 6), top = D.frei.filter(genug).sort((x, y) => y.n - x.n).slice(0, 6);
  const einblenden = !stimmenDa || $('stimmen').querySelector('.ein'); stimmenDa = true; // auch wenn die Liste neu gemalt wird, bevor sie jemand gesehen hat
  const reihe = (r, rechts) => `<li><a href="#bewerten/${r.id}"><span><b>${esc(r.name)}</b>${esc(r.marke)}</span>${rechts}</a></li>`;
  $('stimmen').innerHTML = (fast.length ? `<div class="gruppe"><h2>Hier fehlen noch Stimmen</h2><p class="mut">Ab 6 Bewertungen taucht ein Belag in der Liste und im Finder auf.</p><ul class="reihe6">${fast.map((r) => reihe(r, `<span class="rest">${punkteReihe(r.n)}noch ${6 - r.n}</span>`)).join('')}</ul></div>` : '')
    + (top.length ? `<div class="gruppe"><h2>Am häufigsten bewertet</h2><ul class="reihe6">${top.filter((r) => r.id > 0).map((r) => reihe(r, `<span class="rest">${mehrzahl(r.n, 'Bewertung', 'Bewertungen')}</span>`)).join('')}</ul></div>` : '')
    + `<div class="gruppe frei"><h2>${tsd(D.alle.filter((r) => r.id > 0 && r.zugelassen).length)} Beläge, ein Register</h2><p>Noppen innen, kurze und lange Noppen, Anti: Hier steht jeder Belag, der im Punktspiel erlaubt ist. ${D.alle.some((r) => r.m) ? `Mitglieder haben schon ${mehrzahl(D.alle.reduce((s, r) => s + r.m, 0), 'Bewertung', 'Bewertungen')} abgegeben.` : 'Von den Mitgliedern hat noch niemand bewertet. Gib die erste Stimme ab.'}</p><a class="btn zwei" href="#vergleich">Beläge durchsuchen</a></div>`;
  if (einblenden) { blendeEin($('stimmen').querySelectorAll('.gruppe>:not(ul),.reihe6 li')); blendeEin($('stimmen').querySelectorAll('ul'), (el) => spiele(el, { opacity: [0, 1] }, 300)); }
}
function malBasis() {
  const n = D.basis.length;
  $('basistext').hidden = !n;
  $('basistext').textContent = `Grundlage sind Startwerte zu ${tsd(n)} Belägen aus vielen Spielerbewertungen. Deine Bewertung kommt auf derselben Skala dazu, gewichtet nach der Zahl der Stimmen. Die Startwerte sind nur zu sehen, solange diese Seite nicht öffentlich ist.`;
}

// ---------- Ansichten
// Name jeder Ansicht: für den Titel im Browser-Tab und als Überschrift für Vorleseprogramme
const NAME = { start: '', fragen: 'Fragebogen', ergebnis: 'Dein Ergebnis', vergleich: 'Beläge vergleichen', bewerten: 'Belag bewerten', erklaerung: 'Was die Zahlen bedeuten', konto: 'Dein Konto', betrieb: 'Übersicht' };
const TABS = Object.keys(NAME);
const BLOCK = { konto: 'bewerten' }; // der eigene Bereich benutzt dieselbe Bühne wie das Bewerten
const rauf = (el) => { const y = el.getBoundingClientRect().top + scrollY; if (scrollY > y) scrollTo(0, Math.max(0, y)); };
let konto; // Anmeldung und Bewertung werden erst geladen, wenn man sie braucht
const holeKonto = (mitLink) => (konto ??= import('./konto.js').then((m) => (m.start(mitLink), m)).catch((e) => { konto = null; console.error(e); $('bewertung').innerHTML = '<p>Die Anmeldung lässt sich gerade nicht laden. Lade die Seite bitte neu.</p>'; }));
// #test/12-v führt zur Rückmeldung für Belag 12 auf der Vorhand, #bewerten/12 zur allgemeinen Bewertung
const ort = () => { const [t, id = ''] = location.hash.slice(1).split('/'), [nr, s] = id.split('-'); return t === 'test' ? ['bewerten', +nr || null, s === 'r' ? 'r' : 'v'] : [TABS.includes(t) ? t : 'start', +nr || null, null]; };
function mal() {
  const [t] = ort();
  if (t === 'start') malStart(); if (t === 'ergebnis') malErg(); if (t === 'vergleich') { malDuell(); malListe(); } if (t === 'erklaerung') malErklaerung();
  if (t === 'bewerten') klebe({ auf: $('platz-bew'), seite: ort()[2] ?? 'v', belag: D.nachId.get(ort()[1]) ?? null });
  if (t === 'konto') klebe({ auf: $('platz-bew'), seite: 'v', belag: jetziger('v') });
}
let tab = null;
// Auftritt der Startseite, einmal je Laden: Sobald sein Foto da ist, rutscht der rote Schläger auf den Tisch, am Rechner von rechts, am Handy von unten.
// Danach springt der Ball. Der schwarze Schläger weiter unten lädt erst nach dem roten.
const held = document.querySelector('.auftakt .schlaeger'), foto = held.complete ? Promise.resolve() : new Promise((f) => { held.onload = held.onerror = f; });
let auftritt; const spielAuf = () => (auftritt ??= (async () => {
  const m = document.querySelector('.mitglied'), rahmen = m.querySelector('.ausschnitt'), u = rahmen.querySelector('img');
  blendeEin([...m.querySelector('.ruf').children]); blendeEin([rahmen], () => { spiele(rahmen, { transform: ['scaleX(1)', 'scaleX(0)'] }, 900, { pseudoElement: '::after' }); spiele(u, { translate: ['24vw 0', '0 0'] }, 900); }, 'zu');
  await foto; u.src = u.dataset.src; held.classList.add('da');
  await spiele(held, innerWidth < 620 ? { translate: ['0 72vh', '0 0'], rotate: ['-10deg', '0deg'] } : { translate: ['46vw -9vw', '0 0'], rotate: ['16deg', '0deg'] }, 900, { composite: 'add' })?.finished;
  if (!ruhig()) (await import('./ball.js')).begruesse();
})().catch((e) => console.warn(e)));
function zeig(ev) {
  const [t, id, s] = ort(); leihe(t === 'ergebnis' ? location.hash.split('/')[1] : '');
  const strich = lage(document.querySelector('nav [aria-current]'));
  if (tab && tab !== t) { document.body.style.setProperty('--wx', TABS.indexOf(t) < TABS.indexOf(tab) ? '-12px' : '12px'); document.body.dataset.weg = ''; }
  document.body.dataset.tab = BLOCK[t] ?? t;
  for (const x of TABS) if (!BLOCK[x]) $('s-' + x).hidden = x !== (BLOCK[t] ?? t);
  document.querySelectorAll('nav a, .ich').forEach((a) => (a.hash === '#' + t ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (tab && tab !== t) wandere(strich, document.querySelector('nav [aria-current]'));
  document.documentElement.classList.remove('tiefer'); tab = t; if (t === 'start') spielAuf(); $('zumd').hidden = true; mal();
  if (t === 'fragen') setTimeout(() => holeProbe().catch(() => {}), 2500); // das Ergebnis kommt als Nächstes
  const name = gast ? 'Geteiltes Ergebnis' : NAME[t]; titel(name); $('ansicht').textContent = name; $('ansicht').hidden = !name;
  if (t === 'bewerten' || t === 'konto') holeKonto().then((m) => m?.zeig(id, s, t === 'konto'));
  if (t === 'betrieb') import('./betrieb.js').then((m) => m.zeig()).catch((e) => { console.error(e); $('betrieb').innerHTML = '<p>Die Übersicht lässt sich gerade nicht laden. Lade die Seite bitte neu.</p>'; });
  if (t !== 'start' && t !== 'betrieb') zaehle('seite:' + t);
  if (ev) { scrollTo(0, 0); $(name ? 'ansicht' : 'main').focus({ preventScroll: true }); } // Vorleseprogramme lesen damit die neue Ansicht vor
}
const geh = (n) => { const von = Math.sign(n - schritt) * 12; schritt = n; if (n === LETZT) new Image().src = 'bild/schlaeger-holz.webp'; /* gleich wird gewechselt */ sichere(K_ANT, { ant: eigene, schritt }); malFragen(); rechne(); rauf($('main')); $('titel').focus({ preventScroll: true }); if (von) herein(document.querySelector('.bogen'), von); };
const setze = (k, i, m, an) => { if (m) { const a = new Set(ant[k] || []); an ? a.add(i) : a.delete(i); if (a.size) ant[k] = [...a]; else delete ant[k]; } else if (an) ant[k] = i; else delete ant[k]; };

$('stufen').onclick = (e) => { const b = e.target.closest('[data-n]'); if (b) geh(+b.dataset.n); };
$('fragenliste').addEventListener('click', (e) => {
  const x = e.target, b = x.closest('button');
  if (x.type === 'radio') { // eigene Einschätzung: zweites Antippen leert das Feld
    const r = D.nachId.get(+x.closest('.schaetz').dataset.r), k = x.closest('.wert').dataset.k, w = ((ant.eigen ??= {})[r.id] ??= {});
    if (w[k] === +x.value) { x.checked = false; delete w[k]; } else w[k] = +x.value;
    if (!Object.keys(w).length) delete ant.eigen[r.id];
    stand(); x.closest('.schaetz').querySelector('[role=status]').innerHTML = fertigText(r); return;
  }
  if (!b) return;
  if (b.dataset.ohne) { if (b.dataset.ohne === '1') ant.ohne = 1; else delete ant.ohne; stand(); malFragen(); $('fragenliste').querySelector(`[data-ohne="${b.dataset.ohne}"]`).focus({ preventScroll: true }); return; }
  if (b.dataset.abgeben) { const r = D.nachId.get(+b.dataset.abgeben); holeKonto().then((m) => { m?.vormerken(r.id, ant.eigen[r.id]); location.hash = 'bewerten/' + r.id; }); return; }
  const { k, b: id, m } = b.dataset, i = +b.dataset.i;
  if (!k && !id) return;
  zaehle('antwort:' + (id ?? k.replace(/_[vr]$/, '')));
  if (id) { const an = !(ist(id + '_v', i) && ist(id + '_r', i)); setze(id + '_v', i, m, an); setze(id + '_r', i, m, an); } else setze(k, i, m, !ist(k, i));
  for (const x of $('fragenliste').querySelectorAll('[data-k]')) x.setAttribute('aria-pressed', ist(x.dataset.k, +x.dataset.i));
  stand();
});
$('fragenliste').addEventListener('change', (e) => { if (!e.target.id.startsWith('staerke_')) return; if (e.target.value) ant[e.target.id] = e.target.value; else delete ant[e.target.id]; stand(); });
$('zur').onclick = () => geh(schritt - 1);
$('vor').onclick = () => { if (schritt === LETZT) location.hash = 'ergebnis'; else geh(schritt + 1); };
$('leeren').onclick = async () => { if (await rueckfrage('Alle Antworten löschen?', 'Danach beginnst du den Finder von vorn. Deine Bewertungen bleiben.', 'Antworten löschen', 'Antworten behalten')) { for (const k in ant) delete ant[k]; geh(0); } };
document.addEventListener('click', (e) => { const b = e.target.closest('[data-e]'); if (!b) return; const id = b.dataset.e, auf = !offen.has(id); auf ? offen.add(id) : offen.delete(id); const t = b.parentNode.querySelector('.erkl'); b.setAttribute('aria-expanded', auf); t.hidden = !auf; if (auf) herein(t, 0, -4); });
$('erg').addEventListener('click', (e) => {
  if (e.target.closest('[data-schaetzen]')) { schritt = LETZT; malFragen(); rechne(); setTimeout(() => $('schaetzen')?.scrollIntoView({ block: 'start' }), 60); return; }
  const k = e.target.closest('[data-n]'), w = e.target.closest('[data-seite]');
  if (k) return waehle(+k.dataset.n);
  if (w) { if (w.dataset.seite !== seite) { const strich = lage($('erg').querySelector('.seitenwahl [aria-pressed=true]')); seite = w.dataset.seite; malSeite(seite === 'r' ? 12 : -12); wandere(strich, w); } return; }
  const x = e.target.dataset?.test, r = x && kandidat()?.r;
  if (r) { if (x === 'an') { merke(r.id, seite, D.nachId); zaehle('test'); } else vergiss(r.id, seite); const y = scrollY; malErg(); scrollTo(0, y); $('ansage').textContent = x === 'an' ? `${r.voll} ist jetzt im Test.` : `${r.voll} ist nicht mehr im Test.`; $('detail').querySelector(x === 'an' ? 'a[href^="#test"]' : '[data-test]')?.focus({ preventScroll: true }); return; }
  const s = e.target.dataset?.v; if (!s) return; const t = E[s].top.map((x) => x.r.id), a = E[s].p.akt?.id; wahl = [t[0] ?? null, t[1] ?? null, t[2] ?? a ?? null]; handWahl = true; wunschSeite = s; location.hash = 'vergleich';
});
$('weg').addEventListener('toggle', (e) => { if (e.target.id === 'rechnung') wegAuf = e.target.open; }, true);
$('platz-erg').addEventListener('click', () => waehle(nummer[seite] + 1));
$('duell').addEventListener('change', (e) => { const i = +e.target.id.slice(4), n = +e.target.value || null, j = n ? wahl.indexOf(n) : -1; handWahl = true; if (j >= 0 && j !== i) { if (wahl[i]) { wahl[j] = wahl[i]; wahl[i] = n; } } else wahl[i] = n; malDuell(); malListe(); $('slot' + i)?.focus(); herein($('slot' + i)?.parentNode.querySelector('b'), 0, 8); });
$('duell').addEventListener('click', (e) => { const s = e.target.dataset?.wunsch; if (s && s !== wunschSeite) { wunschSeite = s; malDuell(); $('duell').querySelector(`[data-wunsch=${s}]`).focus({ preventScroll: true }); } });
$('alleerk').onclick = () => { const b = $('alleerk'), an = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', an); b.textContent = an ? 'Erklärungen ausblenden' : 'Metriken erklären'; for (const x of $('duell').querySelectorAll('[data-e]')) an ? offen.add(x.dataset.e) : offen.delete(x.dataset.e); malDuell(); };
for (const i of ['q', 'marke', 'art', 'alle']) $(i).addEventListener('input', () => { zeige = 20; if (i === 'alle') { sichere(K_ALLE, $('alle').checked); malDuell(); } malListe(); });
$('alle').checked = !!lade(K_ALLE);
$('sort').onchange = () => { handSort = true; sortK = $('sort').value; sortR = AUF[sortK] || -1; zeige = 20; ordne($('liste'), malListe); };
$('lk').onclick = (e) => { const k = e.target.dataset?.s; if (!k) return; handSort = true; if (k === sortK) sortR *= -1; else { sortK = k; sortR = AUF[k] || -1; } zeige = 20; ordne($('liste'), malListe); };
$('mehr').onclick = () => { zeige += 40; malListe(); };
$('zumd').onclick = () => { $('zumd').hidden = true; rauf($('s-vergleich')); };
$('liste').addEventListener('click', (e) => {
  const d = e.target.dataset ?? {};
  if (d.alle) { $('alle').checked = true; sichere(K_ALLE, true); malDuell(); malListe(); return; }
  if (d.ruecksetzen) { $('q').value = $('marke').value = $('art').value = ''; malListe(); return; }
  const n = +d.w;
  if (!n) return;
  const i = wahl.indexOf(n); handWahl = true;
  if (i >= 0) wahl[i] = null; else { const f = wahl.indexOf(null); wahl[f < 0 ? 2 : f] = n; }
  if (!wahl.some(Boolean)) wahl = [n, null, null];
  malDuell(); malListe(); $('zumd').hidden = false;
});

// ---------- Start: der Fragebogen steht sofort, die Beläge kommen nach.
beiAenderung(() => { rechne(); mal(); });
malFragen(); rechne();
// Links aus Mails bringen einen Schlüssel im Anker mit. Er verschwindet sofort aus der Adresszeile und geht nur an den eigenen Server.
const mitLink = () => {
  const [, art, schluessel] = location.hash.match(/^#(bestaetigen|passwort)=([\w-]{43})$/) ?? []; if (!schluessel) return false;
  history.replaceState(null, '', '#konto'); holeKonto(true).then((m) => m?.einloesen(art, schluessel)); zeig(); return true;
};
if (!mitLink()) { zeig(); if (lade('belagfinder-angemeldet')) holeKonto(); }
addEventListener('hashchange', (e) => mitLink() || zeig(e));
$('sprung').onclick = (e) => { e.preventDefault(); $('main').focus(); }; // der Anker selbst würde die Ansicht wechseln
hole().then(() => {
  $('marke').innerHTML = '<option value="">alle</option>' + [...new Set(D.alle.map((r) => r.marke))].sort((a, b) => a.localeCompare(b, 'de')).map((x) => `<option>${esc(x)}</option>`).join('');
  // Wer schon tippt, bekommt nur die Treffer nachgereicht.
  if (/^belag_/.test(document.activeElement?.id)) document.activeElement.dispatchEvent(new Event('input')); else if (schritt === LETZT) malFragen();
}).catch((e) => { console.error(e); fehlt = true; mal(); });
