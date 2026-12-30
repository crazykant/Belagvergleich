// Stellt die Gewichte der Formel anhand der Rückmeldungen nach. Die Formel selbst bleibt immer gleich.
//   Zufriedenheit -> Faktor auf die Wichtigkeit je Eigenschaft: Die Punkte sollen die Zufriedenheit möglichst gut treffen (kleinste Quadrate).
//   „zu viel“ und „zu wenig“ -> Startwert je Eigenschaft.
// Vier Regeln halten das im Rahmen: erst ab 30 Rückmeldungen, höchstens 10 % je Runde, Bindung an die Werte von Hand (je weniger
// Rückmeldungen, desto stärker) und neue Faktoren nur, wenn sie auch Rückmeldungen besser treffen, die beim Rechnen gefehlt haben.
import { AB_RUECKMELDUNGEN, MEHR_IST_OK, NAMEN, START, alsSeite, gueltig, profil, rechenweg, vergleichsbelag } from '../../public/motor.js'
import { flach } from '../../public/werte.js'
import { sql } from './db.mts'
import { belagliste, gewichte } from './werte.mts'

type Satz = Record<string, number>
interface Belag { id: number; voll: string; art: string; v: Record<string, number | null> }
export interface Rueckmeldung { antworten: Record<string, number | number[]>; belag: Belag; vorher: Belag | null; zufrieden: number; urteil: Satz }
export interface Stand { faktor: Satz; start: Satz }

export const SCHRITT = 0.1
const EIG = Object.keys(START), BINDUNG = Math.log(2), GRENZE = Math.log(4), URTEIL_WEITE = 0.15, URTEIL_BINDUNG = 10
const klemm = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const rund = (x: number) => Math.round(x * 1e4) / 1e4

// ---------- Zufriedenheit -> Faktoren
interface Fall { z: number; g: number[]; gqq: number[]; um: number; ug: number }
const faelle = (liste: Rueckmeldung[], start: Satz): Fall[] => liste.map((r) => {
  const p = profil(alsSeite(r.antworten), 'v', r.vorher, { faktor: {}, start } as any), w = rechenweg(r.belag, p), nach = new Map(w.zeilen.map((x: any) => [x.a, x.ab as number]))
  const g = EIG.map((a) => (nach.has(a) ? (p.gew as Satz)[a] : 0))
  return { z: r.zufrieden, g, gqq: EIG.map((a) => nach.get(a) ?? 0), um: w.um, ug: w.g - g.reduce((s, x) => s + x, 0) }
})
const punkte = (f: Fall, ln: number[]) => {
  let s = f.um, g = f.ug
  for (let i = 0; i < ln.length; i++) { const m = Math.exp(ln[i]); s += m * f.gqq[i]; g += m * f.g[i] }
  return 100 * (1 - Math.sqrt(s / g))
}
// Gerade durch die Punktwolke: Zufriedenheit = a + b mal Punkte. b darf nicht negativ werden, sonst wären mehr Punkte schlechter.
function gerade(x: number[], y: number[]) {
  const n = x.length, mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n
  let xx = 0, xy = 0
  for (let i = 0; i < n; i++) { xx += (x[i] - mx) ** 2; xy += (x[i] - mx) * (y[i] - my) }
  const b = xx > 1e-9 ? Math.max(0, xy / xx) : 0
  return { a: my - b * mx, b }
}
const fehler = (liste: Fall[], ln: number[], g = gerade(liste.map((f) => punkte(f, ln)), liste.map((f) => f.z))) => liste.reduce((s, f) => s + (f.z - g.a - g.b * punkte(f, ln)) ** 2, 0)

// Bestes Verhältnis der Gewichte. Jede Abweichung von den Werten von Hand kostet, gemessen an der Streuung der Zufriedenheit.
function beste(liste: Fall[]): number[] {
  const n0 = EIG.map(() => 0), streuung = Math.max(0.25, fehler(liste, n0) / Math.max(1, liste.length - 2))
  const ziel = (ln: number[]) => fehler(liste, ln) / streuung + ln.reduce((s, x) => s + (x / BINDUNG) ** 2, 0)
  let ln = n0, wert = ziel(ln)
  for (let weite = 0.4; weite > 0.01; weite /= 2) for (let besser = true, runde = 0; besser && runde < 12; runde++) {
    besser = false
    for (let i = 0; i < ln.length; i++) for (const d of [weite, -weite]) {
      const v = ln.with(i, klemm(ln[i] + d, -GRENZE, GRENZE)), w = ziel(v)
      if (w < wert - 1e-9) { ln = v; wert = w; besser = true }
    }
  }
  return ln
}
// Fünfmal ein Fünftel weglassen, aus dem Rest lernen und prüfen, ob das Weggelassene besser getroffen wird.
function haelt(liste: Fall[], jetzt: number[]) {
  let neu = 0, alt = 0
  for (let k = 0; k < 5; k++) {
    const lern = liste.filter((_, i) => i % 5 !== k), rest = liste.filter((_, i) => i % 5 === k), ln = beste(lern)
    const g = (x: number[]) => gerade(lern.map((f) => punkte(f, x)), lern.map((f) => f.z))
    neu += fehler(rest, ln, g(ln)); alt += fehler(rest, jetzt, g(jetzt))
  }
  return neu < alt
}

// ---------- Urteile -> Startwerte
// Ein Urteil, das zum Wunsch der Formel passt, ändert nichts. Nur was darüber hinausgeht, zieht am Startwert.
function rest(v: number, w: number, u: number, mehrOk: boolean) {
  if (u > 0) return Math.min(0, v - URTEIL_WEITE - w)
  if (u < 0) return Math.max(0, v + URTEIL_WEITE - w)
  return v > w ? (mehrOk ? 0 : Math.max(0, v - w - URTEIL_WEITE)) : Math.min(0, v - w + URTEIL_WEITE)
}
function neueStarts(liste: Rueckmeldung[], jetzt: Satz): Satz {
  const punkt: Record<string, [number, number, number][]> = {}, aus: Satz = {}
  for (const r of liste) {
    const p = profil(alsSeite(r.antworten), 'v', r.vorher, { faktor: {}, start: {} } as any)
    for (const [a, u] of Object.entries(r.urteil)) {
      const v = r.belag.v[a], w = (p.ziel as Satz)[a]
      if (v != null && w != null && !(p.spur as any)[a].regeln.length) (punkt[a] ??= []).push([v, w, u]) // sonst bestimmt der alte Belag den Wunsch
    }
  }
  for (const a of EIG) {
    const s0 = (START as Satz)[a], s1 = jetzt[a] ?? s0, liste = punkt[a] ?? []
    if (liste.length < AB_RUECKMELDUNGEN) { if (s1 !== s0) aus[a] = s1; continue }
    // Verschiebung, bei der sich die Urteile die Waage halten. Die Bindung zieht sie zum Wert von Hand.
    const zug = (d: number) => liste.reduce((s, [v, w, u]) => s + rest(v, klemm(w + d, 0, 1), u, !!(MEHR_IST_OK as any)[a]), 0) - URTEIL_BINDUNG * d
    let lo = -0.4, hi = 0.4
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (zug(m) > 0) lo = m; else hi = m }
    const s2 = rund(klemm(klemm(s0 + lo, 0.05, 0.95), s1 - SCHRITT * s0, s1 + SCHRITT * s0))
    if (Math.abs(s2 - s0) >= 0.005) aus[a] = s2
  }
  return aus
}

// Eine Runde. Liefert den neuen Stand oder null, wenn sich nichts Nennenswertes ändert.
export function runde(liste: Rueckmeldung[], jetzt: Stand): { stand: Stand | null; bericht: string } {
  const n = liste.length
  if (n < AB_RUECKMELDUNGEN) return { stand: null, bericht: `${n} von ${AB_RUECKMELDUNGEN} Rückmeldungen, noch keine Anpassung` }
  const start = neueStarts(liste, jetzt.start), f = faelle(liste, start), alt = EIG.map((a) => Math.log(jetzt.faktor[a] ?? 1))
  let faktor = { ...jetzt.faktor }, nach = alt
  if (haelt(f, alt)) {
    const ziel = beste(f)
    nach = alt.map((x, i) => klemm(ziel[i], x + Math.log(1 - SCHRITT), x + Math.log(1 + SCHRITT)))
    faktor = Object.fromEntries(EIG.flatMap((a, i) => { const m = rund(Math.exp(nach[i])); return Math.abs(m - 1) < 0.005 ? [] : [[a, m]] }))
  }
  const name = (a: string) => (NAMEN as Record<string, string>)[a], zahl = (x: number) => x.toFixed(2).replace('.', ',')
  const anders = EIG.filter((a) => Math.abs((faktor[a] ?? 1) / (jetzt.faktor[a] ?? 1) - 1) > 0.01), verschoben = EIG.filter((a) => Math.abs((start[a] ?? (START as Satz)[a]) - (jetzt.start[a] ?? (START as Satz)[a])) > 0.004)
  const mittel = (ln: number[]) => zahl(Math.sqrt(fehler(f, ln) / n))
  const bericht = `${n} Rückmeldungen, mittlerer Fehler ${mittel(nach)} statt ${mittel(alt)}. ` + ([...anders.map((a) => `${name(a)} mal ${zahl(faktor[a] ?? 1)}`), ...verschoben.map((a) => `Start ${name(a)} ${zahl(start[a] ?? (START as Satz)[a])}`)].join(', ') || 'Keine Änderung')
  return { stand: anders.length || verschoben.length ? { faktor, start } : null, bericht }
}

// ---------- Mit der Datenbank
// Der Belag vor dem Test, bei zu wenig Bewertungen mit der Einschätzung, die der Spieler damals abgegeben hat
const mitWerten = (r: any, eigen?: Satz): Belag | null => { const a = r && vergleichsbelag(r, { eigen: eigen && { [r.id]: eigen } }); return a?.v.t != null ? a : null }
export async function nachstellen() {
  const zeilen = await sql`select belag, zufrieden, urteil::text as urteil, antworten::text as antworten, vorher, vorher_name from rueckmeldungen order by erstellt, nutzer, belag, seite`
  const jetzt = await gewichte()
  if (zeilen.length < AB_RUECKMELDUNGEN) return { ...runde(zeilen as any, jetzt), neu: false }
  const alle = await belagliste(), nachId = new Map(alle.map((r) => [r.id, r])), nachName = new Map(alle.map((r) => [flach(r.voll), r]))
  const liste = zeilen.flatMap((z): Rueckmeldung[] => {
    const belag = nachId.get(z.belag) as Belag | undefined, vorher = (nachId.get(z.vorher) ?? nachName.get(flach(z.vorher_name ?? ''))) as Belag | undefined, antworten = JSON.parse(z.antworten)
    return belag?.art === 'innen' && belag.v.t != null && gueltig(antworten) ? [{ antworten, belag, vorher: mitWerten(vorher, antworten.eigen), zufrieden: z.zufrieden, urteil: JSON.parse(z.urteil) }] : []
  })
  const { stand, bericht } = runde(liste, jetzt)
  if (stand) await sql`insert into gewichte (faktor, start, rueckmeldungen, bericht) values (${JSON.stringify(stand.faktor)}::jsonb, ${JSON.stringify(stand.start)}::jsonb, ${liste.length}, ${bericht})`
  return { stand, bericht, neu: !!stand }
}
