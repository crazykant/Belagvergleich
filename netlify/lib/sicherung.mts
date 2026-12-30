// Sicherungen: einmal in der Woche alle Daten in eine Datei, und gleich die Probe, ob sich daraus alles wiederherstellen lässt.
// Die Datei hängt an keinem Anbieter, sie enthält nur die Tabellen als JSON.
import { gunzipSync, gzipSync } from 'node:zlib'
import type { PoolClient } from 'pg'
import { ablage } from './ablage.mts'
import { pool, sql } from './db.mts'

// In dieser Reihenfolge wird eingespielt: erst, worauf andere verweisen. Anmeldungen, Links und Eintrittskarten sind nicht dabei, sie wären danach ohnehin ungültig.
const TABELLEN = ['belaege', 'nutzer', 'bewertungen', 'rueckmeldungen', 'gewichte', 'abgleiche', 'meldungen', 'zaehler'] as const
const NUMMERN = ['belaege.id', 'gewichte.fassung', 'abgleiche.id', 'meldungen.id'], BEHALTEN = 5 // Wochen
type Inhalt = { fassung: 1; erstellt: string; tabellen: Record<string, string> }

// Alles in einem Zug, damit Zahlen und Verweise zusammenpassen. ende: commit hält das Ergebnis fest, rollback macht es ungeschehen.
async function amStueck<T>(ende: 'commit' | 'rollback', tu: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect()
  try {
    await db.query('begin isolation level repeatable read')
    const e = await tu(db)
    await db.query(ende)
    return e
  } catch (e) { await db.query('rollback').catch(() => {}); throw e } finally { db.release() }
}
async function lies(db: PoolClient): Promise<Inhalt> {
  const tabellen: Record<string, string> = {}
  for (const t of TABELLEN) tabellen[t] = (await db.query(`select coalesce(json_agg(x), '[]')::text as z from ${t} x`)).rows[0].z
  return { fassung: 1, erstellt: new Date().toISOString(), tabellen }
}
const fingerabdruck = async (db: PoolClient) => { const f: Record<string, string> = {}; for (const t of TABELLEN) { const [z] = (await db.query(`select count(*)::int as n, md5(coalesce(string_agg(x::text, '|' order by x::text), '')) as m from ${t} x`)).rows; f[t] = `${z.n} ${z.m}` } return f }
async function ersetze(db: PoolClient, { tabellen }: Inhalt) {
  for (const t of [...TABELLEN].reverse()) await db.query(`delete from ${t}`)
  for (const t of TABELLEN) await db.query(`insert into ${t} overriding system value select * from jsonb_populate_recordset(null::${t}, $1::jsonb)`, [tabellen[t] ?? '[]'])
  await db.query('delete from nutzer where id in (select id from geloescht)') // wer sein Konto gelöscht hat, bleibt gelöscht
  for (const n of NUMMERN) { const [t, s] = n.split('.'); await db.query(`select setval(pg_get_serial_sequence('${t}', '${s}'), (select coalesce(max(${s}), 0) + 1 from ${t}), false)`) }
}

export const auspacken = (datei: Buffer): Inhalt => {
  const i = JSON.parse(gunzipSync(datei).toString())
  if (i?.fassung !== 1 || !TABELLEN.every((t) => typeof i.tabellen?.[t] === 'string')) throw new Error('Das ist keine vollständige Sicherung.')
  return i
}

// Legt eine Sicherung an und spielt sie zur Probe ein. Die Probe wird danach zurückgenommen, im Betrieb ändert sich nichts.
export async function sichere() {
  const { datei, mangel, zeilen } = await amStueck('rollback', async (db) => {
    const vorher = await fingerabdruck(db), datei = gzipSync(JSON.stringify(await lies(db)))
    let mangel = ''
    try {
      await ersetze(db, auspacken(datei))
      const nachher = await fingerabdruck(db); mangel = TABELLEN.filter((t) => vorher[t] !== nachher[t]).map((t) => `${t}: ${vorher[t].split(' ')[0]} Zeilen vorher, ${nachher[t].split(' ')[0]} nachher`).join('; ')
    } catch (e) { mangel = String((e as Error)?.message ?? e).slice(0, 300) }
    return { datei, mangel, zeilen: Object.values(vorher).reduce((s, x) => s + parseInt(x), 0) }
  })
  const name = `belagfinder-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json.gz`, wo = await ablage()
  await wo.speichere(name, datei)
  await sql`insert into sicherungen (datei, zeilen, bytes, mangel) values (${name}, ${zeilen}, ${datei.length}, ${mangel}) on conflict (datei) do nothing`
  for (const alt of await sql`delete from sicherungen where erstellt < now() - ${BEHALTEN} * interval '7 days' returning datei`) await wo.loesche(alt.datei)
  return { datei: name, zeilen, bytes: datei.length, mangel }
}
export const holeSicherung = async (name: string) => ((await sql`select 1 from sicherungen where datei = ${name}`)[0] ? (await ablage()).lade(name) : null)

// Ersetzt alle Daten durch die aus einer Sicherung. Danach sind alle abgemeldet.
export const spieleEin = (datei: Buffer) => { const inhalt = auspacken(datei); return amStueck('commit', (db) => ersetze(db, inhalt)) }

// Räumt weg, was niemand mehr braucht. Die Fristen stehen auch in der Datenschutzerklärung.
export async function raeumeAuf() {
  await sql`delete from nutzer where bestaetigt is null and mail is not null and erstellt < now() - interval '2 days'`
  await sql`delete from sitzungen where zuletzt < now() - interval '30 days'`
  await sql`delete from links where erstellt < now() - interval '2 days'`
  await sql`delete from versuche where zeit < now() - interval '2 days'`
  await sql`delete from karten where benutzt < now() - interval '1 day'`
  await sql`delete from meldungen where erledigt < now() - interval '90 days' or erstellt < now() - interval '1 year'`
  await sql`delete from zaehler where tag < current_date - 730`
  await sql`delete from geloescht where am < now() - interval '60 days'`
}
