import { getUser, type User } from '@netlify/identity'
import { nameMangel } from '../../public/regeln.js'
import { sql } from './db.mts'

export const nameGueltig = (name: unknown): name is string => !nameMangel(name)

// Kennung ist die Nummer, die Netlify jedem Konto gibt. Den Namen hält die Datenbank selbst eindeutig (Index nutzer_name), ohne Rücksicht auf Großschreibung.

export const nameFrei = async (name: string) => !(await sql`select 1 from nutzer where lower(name) = lower(${name})`)[0]

export interface Konto { id: string; mail: string; name: string | null; wunsch: string; seit: string | null }

// Wer angemeldet ist und seine Mail bestätigt hat. Netlify prüft dabei den Anmeldeschlüssel aus dem Cookie.
// name ist null, solange kein gültiger freier Benutzername feststeht.
export async function konto(): Promise<Konto | 'fremd' | 'unbestaetigt'> {
  const user: User | null = await getUser()
  if (!user) return 'fremd'
  // Netlify gibt einen Anmeldeschlüssel erst nach der Bestätigung aus. Fehlt createdAt, kennen wir nur diesen Schlüssel, und er genügt.
  if (user.createdAt && !user.confirmedAt) return 'unbestaetigt'
  const wunsch = user.userMetadata?.benutzername
  const basis = { id: user.id, mail: user.email ?? '', wunsch: typeof wunsch === 'string' ? wunsch.slice(0, 40) : '', seit: null }
  const da = await sql`select name, erstellt::date::text as seit from nutzer where id = ${user.id}`
  if (da[0]) return { ...basis, name: da[0].name as string, seit: da[0].seit as string }
  return { ...basis, name: nameGueltig(wunsch) ? await anlegen(user.id, wunsch) : null }
}

// Legt das Konto mit diesem Namen an. Gibt null zurück, wenn ihn schon jemand hat.
export async function anlegen(id: string, name: string): Promise<string | null> {
  const neu = await sql`insert into nutzer (id, name) values (${id}, ${name}) on conflict do nothing returning name`
  if (neu[0]) return neu[0].name as string
  const da = await sql`select name from nutzer where id = ${id}`
  return da[0] ? (da[0].name as string) : null
}
