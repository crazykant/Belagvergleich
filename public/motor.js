// Auswertung: Antworten -> Wunschprofil je Seite -> Rangliste. Alles rechnet mit 0 bis 1, angezeigt wird die Skala 0 bis 10.
import { GENUG, METRIKEN } from './metriken.js';

export const NAMEN = { f: 'Verzeiht Fehler', ...Object.fromEntries(Object.entries(METRIKEN).map(([k, m]) => [k, m.name])) };
export const ERKLAERUNG = {
  f: { was: 'Wie gut der Belag unsaubere Treffer ausgleicht. Das bewertet niemand direkt, die Seite rechnet es aus: 45 % Kontrolle, 25 % weicher Schwamm, 15 % wenig klebrig, 15 % wenig Tempo.', hoch: 'Auch schlecht getroffene Bälle landen öfter auf dem Tisch.', tief: 'Stellung und Armzug müssen stimmen.' },
  ...METRIKEN,
};
// Metriken, die für Beläge mit Noppen innen gelten
export const GLATT = ['f', 'k', 's', 't', 'h', 'o', 'g', 'b', 'w', 'd'];

// Mitte und Wichtigkeit ohne jede Antwort
const BASIS = { t: .5, s: .6, k: .6, f: .5, h: .5, o: .22, g: .6, w: .5, b: .5, d: .5 };
const GEWICHT = { t: 1, s: 1, k: 1, f: 1, h: .6, o: .6, g: .35, w: .15, b: .25, d: .1 };
export const MEHR_IST_OK = { k: 1, f: 1, g: 1, d: 1 };
export const klemm = (x) => Math.max(0, Math.min(1, x));

// Bereich: [Kurzname, Titel, Fragen]. Frage: [id, Text, Typ, Antworten, Zusatz]. Antwort: [Text, Wirkung]
// Typ: k Skala, e eine Antwort, x mehrere Antworten, s eine Antwort je Seite, m mehrere Antworten je Seite
// Reihenfolge der Antworten nicht ändern: gespeichert wird ihre Nummer.
export const SEITIG = { s: 1, m: 1 }, MEHRERE = { x: 1, m: 1 };
export const FRAGEN = [
['Training','Du und dein Training',[
 ['ttr','Welche Spielstärke hast du ungefähr?','k',[['unter 1000',{f:.3,k:.25,t:-.3,h:-.2,o:-.1}],['ab 1000',{f:.2,k:.15,t:-.15,h:-.1}],['ab 1200',{f:.1,k:.1,t:-.05}],['ab 1400',{t:.05,s:.05}],['ab 1600',{t:.12,s:.1,h:.1}],['ab 1800',{t:.2,s:.15,h:.2,f:-.1}]],'TTR oder LivePZ'],
 ['training','Wie oft trainierst du pro Woche?','k',[['nicht jede Woche',{f:.25,h:-.15,o:-.08}],['1-mal',{f:.12,h:-.06}],['2-mal',{}],['3-mal und öfter',{t:.08,h:.1,s:.05}]]],
 ['ziel','Was willst du in der nächsten Saison vor allem?','e',[['sicherer werden, weniger Geschenke',{f:.25,k:.2}],['mehr Druck und direkte Punkte',{t:.25,s:.1}],['mehr Schnitt und Variation',{s:.25,g:.1}],['Technik umstellen oder verbessern',{f:.15,k:.15,g:.1}]]]]],
['Beinarbeit','Beinarbeit und Stellung',[
 ['beine','Wie gut stehst du zum Ball?','e',[['oft falsch, dann schlage ich nur mit dem Arm',{f:.28,k:.15,h:-.15}],['seitlich gut, vor und zurück zu langsam',{f:.14,b:.1}],['meistens rechtzeitig',{}],['fast immer richtig',{t:.12,h:.12}]]],
 ['abstand','Wo spielst du die meisten Ballwechsel?','k',[['direkt am Tisch',{t:-.1,k:.12,o:.06}],['1 bis 2 Schritte dahinter',{}],['Halbdistanz',{t:.2,b:.12}],['weit hinten',{t:.28,b:.2}]]],
 ['zurueck','Was passiert, wenn du in die weite Ecke musst?','e',[['der Ball geht oft ins Aus oder ins Netz',{f:.2}],['ich bringe ihn passiv zurück',{k:.12,g:.05}],['ich ziehe auch aus der Bewegung',{s:.08,t:.08}]]]]],
['Schläge','Schläge und Fehler',[
 ['schlag','Womit machst du die meisten Punkte?','s',[['Topspin mit viel Schnitt',{s:.28,b:.08}],['schneller, harter Topspin',{t:.22,s:.1,h:.1}],['Schuss oder Konter',{t:.2,s:-.18,o:-.12,b:-.12}],['Block und Platzierung',{k:.22,t:-.05,s:-.08}],['sicher im Spiel halten',{f:.25,k:.2,t:-.18}]]],
 ['armzug','Wie sieht dein Armzug aus?','s',[['kurz und eher langsam',{h:-.3,f:.1,o:-.1}],['mittel',{}],['lang und schnell',{h:.22,t:.05,o:.05}]]],
 ['eroeffnung','Wie läuft deine Eröffnung gegen Unterschnitt?','s',[['sicher und mit Schnitt',{s:.08}],['geht oft ins Netz',{b:.28,s:.12,f:.12,h:-.08}],['geht oft zu lang',{t:-.22,b:-.12,f:.12}],['ich schupfe lieber',{k:.15,f:.08}]]],
 ['gegen','Was machst du gegen einen harten Topspin?','s',[['Gegentopspin',{s:.1,h:.14,t:.05}],['aktiver Block',{k:.1,h:.05}],['passiver Block',{k:.2,o:-.12,t:-.1}],['ich weiche zurück',{t:.12,b:.1}]]],
 ['fehler','Welcher Fehler kommt am häufigsten vor?','s',[['Ball geht ins Netz',{b:.2,t:.05,f:.1}],['Ball geht zu lang',{t:-.25,k:.12,f:.12}],['Ball springt beim Block weg',{t:-.2,o:-.15,k:.2}],['Ball rutscht ohne Schnitt durch',{s:.18,h:-.12,f:.08}],['keine klare Tendenz',{f:.08}]]],
 ['druck','Was passiert, wenn du zu spät dran bist?','s',[['ich treffe unsauber und mache Fehler',{f:.3,h:-.12}],['ich blocke ihn irgendwie zurück',{k:.12}],['ich spiele trotzdem aktiv',{t:.05}]]]]],
['Annahme','Aufschlag, Annahme und Gegner',[
 ['auf','Wie wichtig sind dir Punkte direkt mit dem Aufschlag?','e',[['sehr wichtig, ich lebe vom Schnitt',{s:.22,o:.14}],['er bereitet den nächsten Ball vor',{s:.08}],['er soll nur sicher kommen',{k:.08}]]],
 ['rueck','Wie nimmst du kurze Aufschläge an?','s',[['kurz ablegen',{k:.15,t:-.12,o:.08}],['langer Schupf',{s:.06,k:.05}],['Flip oder Banane',{s:.12,h:-.06,g:.05}],['da mache ich viele Fehler',{f:.15,o:-.18,k:.15,t:-.08}]]],
 ['fremd','Wie kommst du mit starkem Schnitt des Gegners klar?','s',[['schlecht, da mache ich Fehler',{o:-.28,s:-.1,f:.15,k:.1}],['meistens gut',{}],['gut, ich nutze ihn aus',{s:.1,o:.08}]]],
 ['gegner','Gegen wen tust du dich schwer?','x',[['lange Noppen oder Anti',{f:.12,k:.12,g:.1}],['Abwehrspieler',{f:.12,b:.1,s:.05}],['harte Angreifer',{k:.15,f:.05,t:-.08}]],'Mehrere möglich, auch keine']]],
['Material','Dein Material',[
 ['holz','Wie schnell ist dein Holz?','k',[['ALL oder DEF',{t:.14}],['OFF-',{}],['OFF',{t:-.1,f:.05}],['OFF+ oder Carbon',{t:-.2,f:.08,h:-.08}]]],
 ['stoert','Was stört dich an deinem Belag?','m',[['verzeiht zu wenig',{f:.45,k:.15,o:-.12}],['zu langsam',{t:.35}],['zu schnell',{t:-.35}],['zu wenig Schnitt',{s:.35}],['zu empfindlich gegen fremden Schnitt',{o:-.35}],['zu hart',{h:-.35}],['zu weich',{h:.35}],['zu schnell abgespielt',{d:.4}],['nichts, er ist nur alt',{}]],'Mehrere möglich'],
 ['bleibt','Was soll so bleiben, wie es ist?','m',[['Tempo',{},'t'],['Schnitt',{},'s'],['Gefühl und Härte',{},'h'],['Oberfläche',{},'o']],'Mehrere möglich'],
 ['umstieg','Wie viel Umgewöhnung ist okay?','k',[['möglichst wenig',{},.9],['ein paar Trainings',{},.4],['völlig offen',{},0]]],
 ['arm','Soll der Schläger leicht bleiben?','e',[['egal',{}],['ja, sonst merke ich den Arm',{w:-.4,h:-.12}],['ja, kopflastig stört mich',{w:-.3}]]]]]
];
export const alleFragen = () => FRAGEN.flatMap((b) => b[2]);
export const felder = ([id, , typ]) => (SEITIG[typ] ? [id + '_v', id + '_r'] : [id]);

// Tempo, Spin und Kontrolle: Nutzer vergeben fast nur hohe Zahlen, deshalb zählt der Abstand zum Durchschnitt aller Beläge.
// Bis genug Beläge bewertet sind, stützt eine angenommene Mitte und Streuung die Rechnung.
const ANNAHME = { t: [8.7, .4], s: [8.9, .4], k: [8.7, .3] };
// Für die übrigen Metriken gilt die Zahl selbst, im Bereich, den Beläge tatsächlich erreichen. [bei 0, bei 1, Mitte]
const FEST = { h: [1.5, 9.5, 5.5], o: [0, 9, 2.5], g: [6, 9.4, 8], b: [3.5, 8.2, 6], w: [2, 7.7, 5], d: [5.5, 9.2, 7.6] };
const MITTE_ZAEHLT = 6; // Gewicht der Annahme, gerechnet in Belägen

// Setzt r.v (0 bis 1 je Metrik) und liefert je Metrik die Umrechnung zurück auf die angezeigte Skala.
// r.w = Durchschnitt, r.c = Zahl der Angaben je Metrik
export function vorbereiten(liste) {
  const basis = liste.filter((r) => r.art === 'innen' && r.n >= GENUG), skala = { f: (v) => v * 10 }, umrechnen = {};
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
  for (const r of liste) {
    r.v = {};
    for (const k in umrechnen) r.v[k] = r.w[k] == null ? null : umrechnen[k](r.w[k], r.c[k]);
    const z = (k, sonst) => r.v[k] ?? sonst;
    r.v.f = r.art === 'innen' ? klemm(.45 * z('k', .5) + .25 * (1 - z('h', .5)) + .15 * (1 - z('o', .2)) + .15 * (1 - z('t', .5))) : null;
    r.w.f = r.v.f == null ? null : r.v.f * 10;
  }
  return skala;
}

// akt = der Belag, den der Spieler auf dieser Seite gerade spielt, falls er Werte hat
export function profil(ant, seite, akt) {
  const d = {}, e = {}, fix = [];
  let halten = 0;
  for (const a in BASIS) d[a] = e[a] = 0;
  for (const [id, , typ, opt] of alleFragen()) {
    const w = ant[SEITIG[typ] ? id + '_' + seite : id];
    if (w == null) continue;
    for (const i of [].concat(w)) {
      const o = opt[i];
      if (!o) continue;
      for (const a in o[1]) { d[a] += o[1][a]; e[a] += Math.abs(o[1][a]); }
      if (id === 'umstieg') halten = o[2];
      if (id === 'bleibt') fix.push(o[2]);
    }
  }
  const ziel = {}, gew = {}, betont = {};
  for (const a in BASIS) {
    ziel[a] = klemm(BASIS[a] + .45 * Math.tanh(d[a] * 1.1));
    gew[a] = GEWICHT[a] + 1.6 * Math.min(e[a], 1.4) * (a === 'w' || a === 'd' ? 1.2 : 1);
    betont[a] = Math.abs(ziel[a] - BASIS[a]) * gew[a];
  }
  if (akt) {
    for (const a of fix) if (akt.v[a] != null) { ziel[a] = .25 * ziel[a] + .75 * akt.v[a]; gew[a] += 1.5; }
    // Was am alten Belag stört, soll der neue sicher anders machen.
    const MIN = { 0: ['f', .1], 1: ['t', .15], 2: ['t', -.15], 3: ['s', .12], 4: ['o', -.2], 5: ['h', -.15], 6: ['h', .15] };
    for (const i of [].concat(ant['stoert_' + seite] ?? [])) {
      const [a, q] = MIN[i] ?? [];
      if (!a || akt.v[a] == null) continue;
      const x = klemm(akt.v[a] + q);
      ziel[a] = q > 0 ? Math.max(ziel[a], x) : Math.min(ziel[a], x);
      gew[a] += 1;
    }
  }
  return { ziel, gew, betont, akt, halten };
}

export function punkte(r, p) {
  let s = 0, g = 0;
  for (const a in p.ziel) {
    const x = r.v[a];
    if (x == null) continue;
    let q = x - p.ziel[a];
    if (MEHR_IST_OK[a] && q > 0) q *= .15;
    s += p.gew[a] * q * q; g += p.gew[a];
  }
  if (p.akt && p.halten) for (const a of ['t', 's', 'h', 'o']) {
    if (p.akt.v[a] == null) continue;
    const q = (r.v[a] ?? p.akt.v[a]) - p.akt.v[a];
    s += p.halten * q * q; g += p.halten * .5;
  }
  return Math.round(100 * (1 - Math.sqrt(s / g)));
}

// So viele Beläge mit genug Bewertungen braucht es mindestens für einen Vorschlag
export const MIN_AUSWAHL = 5;

export function rangliste(liste, ant, seite) {
  const akt = liste.find((r) => r.id === ant['belag_' + seite] && r.art === 'innen') ?? null, p = profil(ant, seite, akt);
  const wahl = liste.filter((r) => r.art === 'innen' && r.n >= GENUG);
  const alle = wahl.map((r) => ({ r, p: punkte(r, p) })).sort((a, b) => b.p - a.p || b.r.n - a.r.n);
  const genug = wahl.length >= MIN_AUSWAHL;
  return { p, alle, genug, zahl: wahl.length, top: genug ? alle.filter((x) => x.r !== akt && x.r.zugelassen).slice(0, 3) : [], akt: akt && { r: akt, p: punkte(akt, p) } };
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
