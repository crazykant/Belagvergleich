// Konten, Passwörter und Anmeldungen. Alles liegt in der eigenen Datenbank, damit die Seite nicht an einen Anbieter gebunden ist.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { nameMangel } from '../../public/regeln.js'
import { sql } from './db.mts'

export interface Konto { id: string; name: string; mail: string; seit: string; betreiber: boolean }

export const nameGueltig = (name: unknown): name is string => !nameMangel(name)
// Den Namen hält die Datenbank eindeutig (Index nutzer_name), ohne Rücksicht auf Großschreibung. Vergeben ist er erst mit bestätigter Mail-Adresse.
// zu: Solange die Seite verschlossen ist, zählt auch ein altes Konto ohne Mail-Adresse als frei, damit sein Besitzer es übernehmen kann.
export const nameFrei = async (name: string, zu: boolean) => !(await sql`select 1 from nutzer where lower(name) = lower(${name}) and (bestaetigt is not null or (mail is null and not ${zu}::boolean))`)[0]

export const pruefsumme = (text: string) => createHash('sha256').update(text).digest('hex')
export const zufall = () => randomBytes(32).toString('base64url')

// Passwörter: scrypt mit 32 MB Speicher und drei Durchgängen, wie es OWASP empfiehlt. Aus der Prüfsumme lässt sich das Passwort nicht zurückrechnen.
const STUFE = { N: 2 ** 15, r: 8, p: 3, maxmem: 2 ** 26 }
const rechne = (pw: string, salz: Buffer) => new Promise<Buffer>((gut, schlecht) => scrypt(pw.normalize('NFKC'), salz, 32, STUFE, (e, h) => (e ? schlecht(e) : gut(h))))
export async function verschluessle(pw: string) {
  const salz = randomBytes(16)
  return `scrypt3.${salz.toString('base64url')}.${(await rechne(pw, salz)).toString('base64url')}`
}
// Gibt es das Konto nicht, rechnet der Server trotzdem. Sonst verriete die Dauer der Antwort, welche Adressen ein Konto haben.
const BLIND = `scrypt3.${'A'.repeat(22)}.${'A'.repeat(43)}`
export async function stimmt(pw: string, gespeichert: string | null | undefined) {
  const [, salz, soll] = (gespeichert ?? BLIND).split('.'), ist = await rechne(pw, Buffer.from(salz, 'base64url')), ziel = Buffer.from(soll, 'base64url')
  return ist.length === ziel.length && timingSafeEqual(ist, ziel) && !!gespeichert
}

// Anmeldung: Im Browser liegt ein zufälliger Schlüssel in einem Cookie, das Skripte nicht lesen können. Sie gilt 30 Tage ab dem letzten Besuch.
const KEKS = '__Host-sitzung', TAGE = 30
const keks = (wert: string, sek: number) => `${KEKS}=${wert}; Path=/; Max-Age=${sek}; HttpOnly; Secure; SameSite=Lax`
const ausweis = (req: Request) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(KEKS + '='))?.slice(KEKS.length + 1) ?? ''
export const verlaengert = (req: Request) => keks(ausweis(req), TAGE * 86400)
export const geloescht = keks('', 0)

export async function meldeAn(nutzer: string) {
  const s = zufall()
  await sql`insert into sitzungen (schluessel, nutzer) values (${pruefsumme(s)}, ${nutzer})`
  return keks(s, TAGE * 86400)
}
export const meldeAb = async (req: Request) => { if (ausweis(req)) await sql`delete from sitzungen where schluessel = ${pruefsumme(ausweis(req))}` }
// Nach einem neuen Passwort gelten alle anderen Anmeldungen nicht mehr.
export const meldeAndereAb = (req: Request, nutzer: string) => sql`delete from sitzungen where nutzer = ${nutzer} and schluessel <> ${pruefsumme(ausweis(req))}`

// Wer angemeldet ist, sonst null. Angemeldet sein kann nur, wer seine Mail-Adresse bestätigt hat.
export async function konto(req: Request): Promise<Konto | null> {
  const s = ausweis(req)
  if (s.length !== 43) return null
  const [z] = await sql`select n.id, n.name, n.mail, n.betreiber, (n.erstellt at time zone 'Europe/Berlin')::date::text as seit, s.zuletzt < now() - interval '1 day' as alt
    from sitzungen s join nutzer n on n.id = s.nutzer where s.schluessel = ${pruefsumme(s)} and s.zuletzt > now() - interval '30 days' and n.bestaetigt is not null`
  if (!z) return null
  if (z.alt) await sql`update sitzungen set zuletzt = now() where schluessel = ${pruefsumme(s)}`
  return { id: z.id, name: z.name, mail: z.mail, seit: z.seit, betreiber: z.betreiber }
}

// Bremse je Mail-Adresse: gibt true zurück, wenn in der Zeit schon genug war. zaehle() hält einen Versuch fest.
export const zuViel = async (wer: string, was: string, minuten: number, hoechstens: number) =>
  (await sql`select count(*)::int as n from versuche where wer = ${pruefsumme(wer.toLowerCase())} and was = ${was} and zeit > now() - ${minuten} * interval '1 minute'`)[0].n >= hoechstens
export const zaehle = (wer: string, was: string) => sql`insert into versuche (wer, was) values (${pruefsumme(wer.toLowerCase())}, ${was})`
export const vergiss = (wer: string, was: string) => sql`delete from versuche where wer = ${pruefsumme(wer.toLowerCase())} and was = ${was}`
