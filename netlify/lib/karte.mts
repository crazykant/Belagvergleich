// Eintrittskarte für die Registrierung. Sie ersetzt ein Captcha: kein fremder Dienst, kein Cookie, nichts zum Anklicken.
// Der Server unterschreibt eine Karte, der Browser löst dazu eine kleine Rechenaufgabe, während jemand das Formular ausfüllt.
// Beim Anlegen des Kontos prüft der Server: echte Unterschrift, 4 Sekunden bis 2 Stunden alt, Aufgabe gelöst, noch nie benutzt.
// Eine einzelne Anmeldung merkt davon nichts. Massenhafte Anmeldungen kosten Rechenzeit, und je mehr es werden, desto schwerer wird die Aufgabe.
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { sql } from './db.mts'

export const MIN_SEK = 4, MAX_SEK = 7200, LEICHT = 13, SCHWER = 20
let schluessel: string | null = null

async function lade() {
  const [z] = await sql`select (select wert from schluessel) as wert, (select count(*)::int from karten where benutzt > now() - interval '1 hour') as zahl`
  schluessel = z.wert as string
  return z.zahl as number
}
const zeichen = (text: string) => createHmac('sha256', schluessel!).update(text).digest('hex')

export async function neueKarte() {
  const zahl = await lade(), schwer = Math.min(SCHWER, LEICHT + Math.floor(Math.log2(1 + zahl / 10)))
  const text = `${randomUUID()}.${Math.floor(Date.now() / 1000)}.${schwer}`
  return { karte: `${text}.${zeichen(text)}`, schwer, warte: MIN_SEK }
}

// Gibt den Grund zurück, aus dem eine gelöste Karte nicht gilt, sonst null. Eine gültige Karte ist danach verbraucht.
export async function pruefeKarte(geloest: unknown): Promise<string | null> {
  const t = typeof geloest === 'string' && geloest.length < 200 ? geloest.split('.') : []
  if (t.length !== 5) return 'keine Karte'
  const [id, zeit, schwer, unterschrift, loesung] = t, text = `${id}.${zeit}.${schwer}`
  if (!schluessel) await lade()
  const soll = Buffer.from(zeichen(text)), ist = Buffer.from(unterschrift)
  if (soll.length !== ist.length || !timingSafeEqual(soll, ist)) return 'falsche Unterschrift'
  const alter = Date.now() / 1000 - Number(zeit)
  if (alter < MIN_SEK) return 'zu schnell'
  if (alter > MAX_SEK) return 'abgelaufen'
  if (Math.clz32(createHash('sha256').update(`${text}.${unterschrift}.${loesung}`).digest().readUInt32BE(0)) < Number(schwer)) return 'Aufgabe nicht gelöst'
  await sql`delete from karten where benutzt < now() - interval '1 day'`
  return (await sql`insert into karten (id) values (${id}) on conflict do nothing returning id`)[0] ? null : 'schon benutzt'
}
