// Auswertung: Antworten -> Wunschprofil je Seite -> Rangliste. Alles rechnet mit 0 bis 1, angezeigt wird die Skala 0 bis 10.
import { GENUG, METRIKEN } from './metriken.js';

export const NAMEN = { f: 'Verzeiht Fehler', ...Object.fromEntries(Object.entries(METRIKEN).map(([k, m]) => [k, m.name])) };
export const ERKLAERUNG = {
  f: { was: 'Wie gut der Belag unsaubere Treffer ausgleicht. Das bewertet niemand direkt, die Seite rechnet es aus: 45 % Kontrolle, 25 % weicher Schwamm, 15 % wenig klebrig, 15 % wenig Tempo.', hoch: 'Auch schlecht getroffene Bälle landen öfter auf dem Tisch.', tief: 'Stellung und Armzug müssen stimmen.' },
  ...METRIKEN,
};
// Metriken, die für Beläge mit Noppen innen gelten
export const GLATT = ['f', 'k', 's', 't', 'h', 'o', 'g', 'b', 'w', 'd'];

// Start: Wunsch ohne jede Antwort, von 0 bis 1. Gewicht: Wichtigkeit, bevor Antworten dazukommen.
export const START = { t: .5, s: .6, k: .6, f: .5, h: .5, o: .22, g: .6, w: .5, b: .5, d: .5 };
export const GEWICHT = { t: 1, s: 1, k: 1, f: 1, h: .6, o: .6, g: .35, w: .15, b: .25, d: .1 };
export const MEHR_IST_OK = { k: 1, f: 1, g: 1, d: 1 };
export const klemm = (x) => Math.max(0, Math.min(1, x));
// Alle übrigen Zahlen der Formel. Jede steht auch auf der Seite „Infos“ und im Rechenweg unter dem Vorschlag.
export const STELL = {
  still: .2, // so viel vom Grundgewicht zählt, wenn keine Antwort die Eigenschaft betrifft
  zuschlag: 1.6, grenze: 1.4, selten: 1.2, // Wichtigkeit je Punkt Wirkung, Obergrenze, Faktor für Gewicht und Haltbarkeit
  weite: .45, steil: 1.1, // wie weit und wie schnell Antworten den Wunsch vom Start wegschieben
  bleibt: 1.5, anteil: .75, // „soll so bleiben“: Zuschlag und Anteil des alten Belags am Wunsch
  stoert: 3, // „stört mich“: Zuschlag
  umstieg: .5, // Anteil der Umgewöhnung an der Summe der Gewichte
  mehr: .15, // mehr als gewünscht zählt bei MEHR_IST_OK nur so viel
  eigen: 10, // so viele Bewertungen zählt die eigene Einschätzung des jetzigen Belags
};
// Was am alten Belag stört, soll der neue sicher anders machen. Antwort -> Eigenschaft und Mindestabstand
export const ANDERS = { 0: ['f', .1], 1: ['t', .15], 2: ['t', -.15], 3: ['s', .12], 4: ['o', -.2], 5: ['h', -.15], 6: ['h', .15] };

// Was eine Antwort bewirkt, in Worten. So steht es unter „Infos“ und im Ratgeber.
const zwei = (x) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(2).replace('.', ',');
export function wirkung(id, i, [, effekt, zusatz]) {
  const w = Object.entries(effekt).map(([a, x]) => `${NAMEN[a]} ${zwei(x)}`);
  if (id === 'stoert' && ANDERS[i]) w.push(`${NAMEN[ANDERS[i][0]]} mindestens ${zwei(Math.abs(ANDERS[i][1])).slice(1)} ${ANDERS[i][1] < 0 ? 'unter' : 'über'} dem jetzigen Belag, Wichtigkeit +${STELL.stoert}`);
  if (id === 'bleibt') w.push(`${NAMEN[zusatz]} zu ${STELL.anteil * 100} % wie beim jetzigen Belag, Wichtigkeit +${String(STELL.bleibt).replace('.', ',')}`);
  if (id === 'umstieg' && zusatz) w.push(`Abzug für jeden Unterschied zum jetzigen Belag, Stärke ${String(zusatz).replace('.', ',')}`);
  return w.join(', ') || 'keine Wirkung';
}

// Aus Rückmeldungen gelernt: Faktoren auf die Wichtigkeit und verschobene Startwerte. Ohne Rückmeldungen ist beides leer.
let gelernt = { fassung: 0, faktor: {}, start: {}, zahl: 0, am: null };
export const lerne = (g) => { gelernt = { fassung: 0, faktor: {}, start: {}, zahl: 0, am: null, ...g }; };
export const gelerntes = () => gelernt;

// Bereich: [Kurzname, Titel, Fragen]. Frage: [id, Text, Typ, Antworten, Zusatz]. Antwort: [Text, Wirkung]
// Typ: k Skala, e eine Antwort, x mehrere Antworten, s eine Antwort je Seite, m mehrere Antworten je Seite
// Reihenfolge der Antworten nicht ändern: gespeichert wird ihre Nummer.
export const SEITIG = { s: 1, m: 1 }, MEHRERE = { x: 1, m: 1 };
export const FRAGEN = [
['Training','Du und dein Training',[
 ['ttr','Welche Spielstärke hast du ungefähr?','k',[['unter 1000',{f:.3,k:.25,t:-.3,h:-.2,o:-.1}],['ab 1000',{f:.2,k:.15,t:-.15,h:-.1}],['ab 1200',{f:.1,k:.1,t:-.05}],['ab 1400',{t:.05,s:.05}],['ab 1600',{t:.12,s:.1,h:.1,f:-.05}],['ab 1800',{t:.2,s:.15,h:.2,f:-.1}]],'TTR oder LivePZ'],
 ['training','Wie oft trainierst du pro Woche?','k',[['nicht jede Woche',{f:.25,h:-.15,o:-.08}],['1-mal',{f:.12,h:-.06}],['2-mal',{}],['3-mal und öfter',{t:.08,h:.1,s:.05,f:-.06}]]],
 ['ziel','Was willst du in der nächsten Saison vor allem?','e',[['sicherer werden, weniger Geschenke',{f:.25,k:.2}],['mehr Druck und direkte Punkte',{t:.25,s:.1,f:-.12}],['mehr Schnitt und Variation',{s:.25,g:.1,f:-.06}],['Technik umstellen oder verbessern',{f:.15,k:.15,g:.1}]]]]],
['Beinarbeit','Beinarbeit und Stellung',[
 ['beine','Wie gut stehst du zum Ball?','e',[['oft falsch, dann schlage ich nur mit dem Arm',{f:.28,k:.15,h:-.15}],['seitlich gut, vor und zurück zu langsam',{f:.14,b:.1}],['meistens rechtzeitig',{}],['fast immer richtig',{t:.12,h:.12,f:-.15}]]],
 ['abstand','Wo spielst du die meisten Ballwechsel?','k',[['direkt am Tisch',{t:-.1,k:.12,o:.06}],['1 bis 2 Schritte dahinter',{}],['Halbdistanz',{t:.2,b:.12}],['weit hinten',{t:.28,b:.2}]]],
 ['zurueck','Was passiert, wenn du in die weite Ecke musst?','e',[['der Ball geht oft ins Aus oder ins Netz',{f:.2}],['ich bringe ihn passiv zurück',{k:.12,g:.05}],['ich ziehe auch aus der Bewegung',{s:.08,t:.08,f:-.1}]]]]],
['Schläge','Schläge und Fehler',[
 ['schlag','Womit machst du die meisten Punkte?','s',[['Topspin mit viel Schnitt',{s:.28,b:.08}],['schneller, harter Topspin',{t:.22,s:.1,h:.1,f:-.12}],['Schuss oder Konter',{t:.2,s:-.18,o:-.12,b:-.12,f:-.08}],['Block und Platzierung',{k:.22,t:-.05,s:-.08}],['sicher im Spiel halten',{f:.25,k:.2,t:-.18}]]],
 ['armzug','Wie sieht dein Armzug aus?','s',[['kurz und eher langsam',{h:-.3,f:.1,o:-.1}],['mittel',{}],['lang und schnell',{h:.22,t:.05,o:.05,f:-.08}]]],
 ['eroeffnung','Wie läuft deine Eröffnung gegen Unterschnitt?','s',[['sicher und mit Schnitt',{s:.08,f:-.1}],['geht oft ins Netz',{b:.28,s:.12,f:.12,h:-.08}],['geht oft zu lang',{t:-.22,b:-.12,f:.12}],['ich schupfe lieber',{k:.15,f:.08}]]],
 ['gegen','Was machst du gegen einen harten Topspin?','s',[['Gegentopspin',{s:.1,h:.14,t:.05,f:-.08}],['aktiver Block',{k:.1,h:.05}],['passiver Block',{k:.2,o:-.12,t:-.1}],['ich weiche zurück',{t:.12,b:.1}]]],
 ['fehler','Welcher Fehler kommt am häufigsten vor?','s',[['Ball geht ins Netz',{b:.2,t:.05,f:.1}],['Ball geht zu lang',{t:-.25,k:.12,f:.12}],['Ball springt beim Block weg',{t:-.2,o:-.15,k:.2}],['Ball rutscht ohne Schnitt durch',{s:.18,h:-.12,f:.08}],['keine klare Tendenz',{f:.08}]]],
 ['druck','Was passiert, wenn du zu spät dran bist?','s',[['ich treffe unsauber und mache Fehler',{f:.3,h:-.12}],['ich blocke ihn irgendwie zurück',{k:.12}],['ich spiele trotzdem aktiv',{t:.05,f:-.15}]]]]],
['Annahme','Aufschlag, Annahme und Gegner',[
 ['auf','Wie wichtig sind dir Punkte direkt mit dem Aufschlag?','e',[['sehr wichtig, ich lebe vom Schnitt',{s:.22,o:.14}],['er bereitet den nächsten Ball vor',{s:.08}],['er soll nur sicher kommen',{k:.08}]]],
 ['rueck','Wie nimmst du kurze Aufschläge an?','s',[['kurz ablegen',{k:.15,t:-.12,o:.08}],['langer Schupf',{s:.06,k:.05}],['Flip oder Banane',{s:.12,h:-.06,g:.05,f:-.05}],['da mache ich viele Fehler',{f:.15,o:-.18,k:.15,t:-.08}]]],
 ['fremd','Wie kommst du mit starkem Schnitt des Gegners klar?','s',[['schlecht, da mache ich Fehler',{o:-.28,s:-.1,f:.15,k:.1}],['meistens gut',{}],['gut, ich nutze ihn aus',{s:.1,o:.08,f:-.06}]]],
 ['gegner','Gegen wen tust du dich schwer?','x',[['lange Noppen oder Anti',{f:.12,k:.12,g:.1}],['Abwehrspieler',{f:.12,b:.1,s:.05}],['harte Angreifer',{k:.15,f:.05,t:-.08}]],'Mehrere möglich, auch keine']]],
['Material','Dein Material',[
 ['holz','Wie schnell ist dein Holz?','k',[['ALL oder DEF',{t:.14,f:-.05}],['OFF-',{}],['OFF',{t:-.1,f:.05}],['OFF+ oder Carbon',{t:-.2,f:.08,h:-.08}]]],
 ['stoert','Was stört dich an deinem Belag?','m',[['verzeiht zu wenig',{f:.45,k:.15,o:-.12}],['zu langsam',{t:.35}],['zu schnell',{t:-.35}],['zu wenig Schnitt',{s:.35}],['zu empfindlich gegen fremden Schnitt',{o:-.35}],['zu hart',{h:-.35}],['zu weich',{h:.35}],['zu schnell abgespielt',{d:.4}],['nichts, er ist nur alt',{}]],'Mehrere möglich'],
 ['bleibt','Was soll so bleiben, wie es ist?','m',[['Tempo',{},'t'],['Schnitt',{},'s'],['Gefühl und Härte',{},'h'],['Oberfläche',{},'o']],'Mehrere möglich'],
 ['umstieg','Wie viel Umgewöhnung ist okay?','k',[['möglichst wenig',{},.9],['ein paar Trainings',{},.4],['völlig offen',{},0]]],
 ['arm','Soll der Schläger leicht bleiben?','e',[['egal',{}],['ja, sonst merke ich den Arm',{w:-.4,h:-.12}],['ja, kopflastig stört mich',{w:-.3}]]]]]
];
export const alleFragen = () => FRAGEN.flatMap((b) => b[2]);
// Diese Fragen vergleichen mit dem jetzigen Belag. Wer ohne Vergleich startet (ant.ohne), bekommt sie nicht gestellt.
export const BEZUG = { stoert: 1, bleibt: 1, umstieg: 1 };
// Danach fragt der Finder, wenn es zum jetzigen Belag zu wenig Bewertungen gibt. Die ersten drei braucht er, der Rest ist freiwillig.
export const SCHAETZEN = ['t', 's', 'k', 'h', 'o'], MUSS = 3;
export const felder = ([id, , typ]) => (SEITIG[typ] ? [id + '_v', id + '_r'] : [id]);

// Eine Rückmeldung speichert die Antworten nur für die getestete Seite, ohne den Zusatz _v oder _r.
export const nurSeite = (ant, seite) => {
  const e = !ant.ohne && ant.eigen?.[ant['belag_' + seite]];
  return { ...Object.fromEntries(alleFragen().flatMap(([id, , typ]) => { const w = ant[SEITIG[typ] ? id + '_' + seite : id]; return w == null || (ant.ohne && BEZUG[id]) ? [] : [[id, w]]; })), ...(e && { eigen: e }) };
};
export const alsSeite = (a, seite = 'v') => Object.fromEntries(alleFragen().filter(([id]) => a[id] != null).map(([id, , typ]) => [SEITIG[typ] ? id + '_' + seite : id, a[id]]));
export function gueltig(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a) || !Object.keys(a).some((id) => id !== 'eigen')) return false;
  const fragen = new Map(alleFragen().map((f) => [f[0], f]));
  return Object.entries(a).every(([id, w]) => {
    if (id === 'eigen') return !!w && typeof w === 'object' && Object.entries(w).every(([k, x]) => SCHAETZEN.includes(k) && Number.isInteger(x) && x >= 0 && x <= 10);
    const [, , typ, opt] = fragen.get(id) ?? [], ok = (i) => Number.isInteger(i) && i >= 0 && i < opt.length;
    return !!opt && (MEHRERE[typ] ? Array.isArray(w) && w.length > 0 && new Set(w).size === w.length && w.every(ok) : ok(w));
  });
}
// Eigenschaften, nach denen die Rückmeldung fragt: [zu wenig, zu viel]. Bei Kontrolle und Verzeiht Fehler ist mehr selten ein Mangel.
export const URTEILE = { t: ['zu langsam', 'zu schnell'], s: ['zu wenig', 'zu viel'], k: ['zu wenig', 'mehr als nötig'], f: ['zu wenig', 'mehr als nötig'], h: ['zu weich', 'zu hart'], o: ['zu wenig', 'zu klebrig'], b: ['zu flach', 'zu hoch'] };
// Ab so vielen Rückmeldungen stellt die Seite ihre Gewichte nach.
export const AB_RUECKMELDUNGEN = 30;

// Tempo, Spin und Kontrolle: Nutzer vergeben fast nur hohe Zahlen, deshalb zählt der Abstand zum Durchschnitt aller Beläge.
// Bis genug Beläge bewertet sind, stützt eine angenommene Mitte und Streuung die Rechnung.
const ANNAHME = { t: [8.7, .4], s: [8.9, .4], k: [8.7, .3] };
// Für die übrigen Metriken gilt die Zahl selbst, im Bereich, den Beläge tatsächlich erreichen. [bei 0, bei 1, Mitte]
const FEST = { h: [1.5, 9.5, 5.5], o: [0, 9, 2.5], g: [6, 9.4, 8], b: [3.5, 8.2, 6], w: [2, 7.7, 5], d: [5.5, 9.2, 7.6] };
const MITTE_ZAEHLT = 6; // Gewicht der Annahme, gerechnet in Belägen

// Rechnet die Werte eines Belags auf 0 bis 1 um, so wie es vorbereiten() zuletzt festgelegt hat.
let umrechnen = {};
function werten(r) {
  r.v = {};
  for (const k in umrechnen) r.v[k] = r.w[k] == null ? null : umrechnen[k](r.w[k], r.c[k]);
  const z = (k, sonst) => r.v[k] ?? sonst;
  r.v.f = r.art === 'innen' ? klemm(.45 * z('k', .5) + .25 * (1 - z('h', .5)) + .15 * (1 - z('o', .2)) + .15 * (1 - z('t', .5))) : null;
  r.w.f = r.v.f == null ? null : r.v.f * 10;
  return r;
}
// Setzt r.v (0 bis 1 je Metrik) und liefert je Metrik die Umrechnung zurück auf die angezeigte Skala.
// r.w = Durchschnitt, r.c = Zahl der Angaben je Metrik
export function vorbereiten(liste) {
  const basis = liste.filter((r) => r.art === 'innen' && r.n >= GENUG), skala = { f: (v) => v * 10 };
  umrechnen = {};
  for (const k in ANNAHME) {
    const [am, as] = ANNAHME[k], werte = basis.filter((r) => r.w[k] != null);
    const mitte = (am * MITTE_ZAEHLT + werte.reduce((s, r) => s + r.w[k], 0)) / (MITTE_ZAEHLT + werte.length);
    // Wenige Bewertungen zählen weniger: der Wert rückt zur Mitte.
    const ruhig = (x, n) => mitte + (x - mitte) * n / (n + 5);
    const streu = Math.sqrt((as * as * MITTE_ZAEHLT + werte.reduce((s, r) => s + (ruhig(r.w[k], r.c[k]) - mitte) ** 2, 0)) / (MITTE_ZAEHLT + werte.length));
    umrechnen[k] = (x, n) => klemm(.5 + (ruhig(x, n) - mitte) / (4 * streu));
    skala[k] = (v) => Math.max(0, Math.min(10, mitte + (v - .5) * 4 * streu));
  }
  for (const k in FEST) {
    const [lo, hi, mitte] = FEST[k];
    umrechnen[k] = (x, n) => (n < 3 ? null : klemm((mitte + (x - mitte) * n / (n + 2) - lo) / (hi - lo)));
    skala[k] = (v) => lo + v * (hi - lo);
  }
  liste.forEach(werten);
  return skala;
}

// Hat der jetzige Belag zu wenig Bewertungen, schätzt der Spieler ihn selbst ein. Das zählt wie STELL.eigen Bewertungen.
export const geschaetzt = (e) => !!e && SCHAETZEN.slice(0, MUSS).every((k) => e[k] != null);
export function mitSchaetzung(r, e) {
  const x = { ...r, w: { ...r.w }, c: { ...r.c }, eigen: true };
  for (const k in e) { const n = x.c[k] ?? 0; x.w[k] = ((x.w[k] ?? 0) * n + e[k] * STELL.eigen) / (n + STELL.eigen); x.c[k] = n + STELL.eigen; }
  return werten(x);
}
// Der Belag, mit dem der Finder vergleicht, oder null: ohne Vergleich gestartet, Noppen außen oder keine Werte
export function vergleichsbelag(r, ant) {
  if (!r || ant.ohne || r.art !== 'innen') return null;
  const e = r.n < GENUG && ant.eigen?.[r.id];
  return geschaetzt(e) ? mitSchaetzung(r, e) : r.n ? r : null;
}

// akt = der Belag, den der Spieler auf dieser Seite gerade spielt, falls er Werte hat. g = Gelerntes.
// spur hält je Eigenschaft fest, wie Wunsch und Wichtigkeit entstehen. Daraus baut die Seite den Rechenweg.
export function profil(ant, seite, akt, g = gelernt) {
  const spur = {}, ziel = {}, gew = {}, betont = {}, bleibt = [];
  let halten = 0;
  for (const a in START) spur[a] = { start: g.start[a] ?? START[a], faktor: g.faktor[a] ?? 1, antworten: [], regeln: [], d: 0, e: 0, extra: 0 };
  for (const [id, text, typ, opt] of alleFragen()) {
    const w = ant[SEITIG[typ] ? id + '_' + seite : id];
    if (w == null || (ant.ohne && BEZUG[id])) continue;
    for (const i of [].concat(w)) {
      const o = opt[i];
      if (!o) continue;
      for (const a in o[1]) { const z = spur[a]; z.antworten.push([text, o[0], o[1][a]]); z.d += o[1][a]; z.e += Math.abs(o[1][a]); }
      if (id === 'umstieg') halten = o[2];
      if (id === 'bleibt') bleibt.push(o[2]);
    }
  }
  for (const a in START) {
    const z = spur[a];
    z.grund = GEWICHT[a] * (z.e ? 1 : STELL.still);
    z.zuschlag = STELL.zuschlag * Math.min(z.e, STELL.grenze) * (a === 'w' || a === 'd' ? STELL.selten : 1);
    ziel[a] = z.aus = klemm(z.start + STELL.weite * Math.tanh(z.d * STELL.steil));
    betont[a] = Math.abs(z.aus - z.start) * (z.grund + z.zuschlag);
  }
  if (akt) {
    for (const a of bleibt) if (akt.v[a] != null) { ziel[a] = (1 - STELL.anteil) * ziel[a] + STELL.anteil * akt.v[a]; spur[a].extra += STELL.bleibt; spur[a].regeln.push(['bleibt', ziel[a]]); }
    for (const i of [].concat(ant['stoert_' + seite] ?? [])) {
      const [a, q] = ANDERS[i] ?? [];
      if (!a || akt.v[a] == null) continue;
      const x = klemm(akt.v[a] + q);
      ziel[a] = q > 0 ? Math.max(ziel[a], x) : Math.min(ziel[a], x);
      spur[a].extra += STELL.stoert; spur[a].regeln.push([q > 0 ? 'mindestens' : 'hoechstens', x]);
    }
  }
  for (const a in START) gew[a] = (spur[a].grund + spur[a].zuschlag + spur[a].extra) * spur[a].faktor;
  return { ziel, gew, betont, spur, akt, halten };
}

// Der ganze Weg vom Wunschprofil zu den Punkten. Der Abzug verteilt sich auf die Eigenschaften nach ihrem Anteil.
export function rechenweg(r, p) {
  const zeilen = [];
  let s = 0, g = 0, um = 0;
  for (const a in p.ziel) {
    const wert = r.v[a];
    if (wert == null) continue;
    let q = wert - p.ziel[a];
    if (MEHR_IST_OK[a] && q > 0) q *= STELL.mehr;
    const ab = p.gew[a] * q * q;
    s += ab; g += p.gew[a]; zeilen.push({ a, wert, q, ab });
  }
  if (p.akt && p.halten) for (const a of ['t', 's', 'h', 'o']) {
    if (p.akt.v[a] == null) continue;
    const q = (r.v[a] ?? p.akt.v[a]) - p.akt.v[a];
    um += p.halten * q * q; g += p.halten * STELL.umstieg;
  }
  s += um;
  const abzug = 100 * Math.sqrt(s / g), teil = (x) => (s ? abzug * x / s : 0);
  for (const z of zeilen) z.punkte = teil(z.ab);
  return { zeilen, um, umPunkte: teil(um), s, g, abzug, p: Math.round(100 - abzug) };
}
export const punkte = (r, p) => rechenweg(r, p).p;

// Erst mit mindestens einer beantworteten Frage weiß der Finder etwas über diese Schlägerseite. Vorher empfiehlt er nichts.
export const beantwortet = (ant, seite) => alleFragen().some(([id, , typ]) => { const x = ant[SEITIG[typ] ? `${id}_${seite}` : id]; return !(ant.ohne && BEZUG[id]) && (Array.isArray(x) ? x.length > 0 : x != null); });

// So viele Beläge mit genug Bewertungen braucht es mindestens für einen Vorschlag
export const MIN_AUSWAHL = 5;

// jetzt = der Belag, den der Spieler auf dieser Seite spielt, auch wenn er noch keine Werte hat
export function rangliste(liste, ant, seite, jetzt = liste.find((r) => r.id === ant['belag_' + seite])) {
  const akt = vergleichsbelag(jetzt, ant), p = profil(ant, seite, akt);
  const wahl = liste.filter((r) => r.art === 'innen' && r.n >= GENUG);
  const alle = wahl.map((r) => ({ r, p: punkte(r, p) })).sort((a, b) => b.p - a.p || b.r.n - a.r.n);
  const genug = wahl.length >= MIN_AUSWAHL;
  return { p, alle, genug, zahl: wahl.length, top: genug ? alle.filter((x) => x.r.zugelassen && (ant.ohne || x.r.id !== jetzt?.id)).slice(0, 3) : [], akt: akt && { r: akt, p: punkte(akt, p) } };
}

export function staerke(p, r) {
  const x = .5 + (p.ziel.t - .5) * .8 - (p.ziel.f - .5) * .7 - ((r?.v.t ?? .6) - .6) * .35;
  return x < .33 ? '1,8 mm' : x < .72 ? '2,0 mm' : '2,1 mm bis max';
}

// Das Wunschprofil in Worten: [Grenze, Wort darunter] ... [Wort darüber]
const WORTE = {
  f: [[.42, 'nicht so wichtig'], [.62, 'mittel'], ['viel']],
  k: [[.45, 'mittel'], [.7, 'hoch'], ['sehr hoch']],
  s: [[.42, 'wenig'], [.7, 'viel'], ['sehr viel']],
  t: [[.4, 'ruhig'], [.62, 'mittel'], ['schnell']],
  h: [[.4, 'weich'], [.62, 'mittelhart'], ['hart']],
  o: [[.34, 'griffig'], [.55, 'leicht klebrig'], ['klebrig']],
  g: [[.5, 'nicht so wichtig'], ['fein dosierbar']],
  b: [[.4, 'flach'], [.62, 'mittel'], ['hoch']],
  w: [[.42, 'leicht'], ['egal']],
};
export const wort = (p, a) => WORTE[a].find(([g]) => typeof g === 'string' || p.ziel[a] < g).at(-1);

// Drei Stichworte für den Belag auf dem Tisch: die Härte und das, was die Antworten am stärksten betonen
export function kurzprofil(p) {
  const S = {
    s: () => wort(p, 's') + ' Spin', t: () => ({ ruhig: 'ruhiges Tempo', mittel: 'mittleres Tempo', schnell: 'schnell' })[wort(p, 't')],
    f: () => (p.ziel.f > .55 ? 'verzeiht Fehler' : null), k: () => (p.ziel.k > .62 ? 'viel Kontrolle' : null), o: () => wort(p, 'o'),
    b: () => ({ flach: 'flacher Ballbogen', hoch: 'hoher Ballbogen' })[wort(p, 'b')],
  };
  const rest = Object.keys(S).sort((a, b) => p.betont[b] - p.betont[a]).map((a) => S[a]()).filter(Boolean).slice(0, 2);
  return [wort(p, 'h'), ...rest];
}
