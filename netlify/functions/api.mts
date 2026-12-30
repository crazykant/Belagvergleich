import { inflateRawSync } from 'node:zlib'
import type { Config, Context } from '@netlify/functions'
import { admin, verifyRequestOrigin } from '@netlify/identity'
import { purgeCache } from '@netlify/cache'
import { sql } from '../lib/db.mts'
import { anlegen, konto, nameFrei, nameGueltig, type Konto } from '../lib/konto.mts'
import { ARTEN, METRIKEN, bogenFuer } from '../../public/metriken.js'

type Kuerzel = keyof typeof METRIKEN
type Zeile = Record<string, any>

// So viele neue Bewertungen darf ein Konto in 24 Stunden abgeben. Ändern geht immer.
const NEU_PRO_TAG = 40

class Fehler extends Error {
  constructor(public status: number, text: string, public mehr: object = {}) { super(text) }
}

const privat = (daten: unknown, status = 200) => Response.json(daten, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })

// Öffentliche Antworten liegen im Zwischenspeicher von Netlify. Nach einer Änderung wird die passende Marke geleert.
const oeffentlich = (daten: unknown, marke: string, frist: number) =>
  Response.json(daten, {
    headers: {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Netlify-CDN-Cache-Control': `public, durable, max-age=${frist}, stale-while-revalidate=60`,
      'Netlify-Cache-Tag': marke,
      'X-Content-Type-Options': 'nosniff',
    },
  })

const leeren = (context: Context, marke: string) =>
  context.waitUntil(purgeCache({ tags: [marke] }).catch((e) => console.error('Zwischenspeicher nicht geleert:', e)))

const rund = (z: Zeile) => {
  const aus: Zeile = { id: z.id, n: z.n }
  for (const [k, { feld }] of Object.entries(METRIKEN)) if (z[feld] != null) aus[k] = [z[feld], z[`${feld}_n`]]
  return aus
}

// Durchschnitt und Zahl der Angaben je Metrik, für einen Belag oder für alle
const werte = async (belag: number | null = null) =>
  (await sql`select belag as id, count(*)::int as n,
    round(avg(tempo), 2)::float8 as tempo, count(tempo)::int as tempo_n,
    round(avg(spin), 2)::float8 as spin, count(spin)::int as spin_n,
    round(avg(kontrolle), 2)::float8 as kontrolle, count(kontrolle)::int as kontrolle_n,
    round(avg(stoerung), 2)::float8 as stoerung, count(stoerung)::int as stoerung_n,
    round(avg(umkehr), 2)::float8 as umkehr, count(umkehr)::int as umkehr_n,
    round(avg(haerte), 2)::float8 as haerte, count(haerte)::int as haerte_n,
    round(avg(klebrig), 2)::float8 as klebrig, count(klebrig)::int as klebrig_n,
    round(avg(abstufung), 2)::float8 as abstufung, count(abstufung)::int as abstufung_n,
    round(avg(bogen), 2)::float8 as bogen, count(bogen)::int as bogen_n,
    round(avg(gewicht), 2)::float8 as gewicht, count(gewicht)::int as gewicht_n,
    round(avg(haltbar), 2)::float8 as haltbar, count(haltbar)::int as haltbar_n
    from bewertungen where ${belag}::int is null or belag = ${belag}::int group by belag order by belag`).map(rund)

async function register() {
  const [zeilen, stand] = await Promise.all([
    sql`select id, marke, name, art, art_vorlaeufig as vorl, array_to_string(nr, ', ') as nr, zugelassen from belaege order by lower(marke), lower(name), id`,
    sql`select (max(stand) filter (where erfolg))::text as stand, (max(gelaufen) filter (where erfolg))::date::text as geprueft, (max(stand) filter (where erfolg and quelle = 'dttb'))::text as dttb from abgleiche`,
  ])
  const marken = [...new Set(zeilen.map((z) => z.marke as string))]
  const nummer = new Map(marken.map((m, i) => [m, i]))
  const arten = Object.keys(ARTEN)
  // [id, Marke, Name, Belagart, Nummer, 1 = nicht mehr zugelassen + 2 = Belagart ungeprüft]
  return { ...stand[0], arten, marken, belaege: zeilen.map((z) => [z.id, nummer.get(z.marke), z.name, arten.indexOf(z.art), z.nr, (z.zugelassen ? 0 : 1) + (z.vorl ? 2 : 0)]) }
}

// Startwerte stehen gepackt in der Umgebungsvariable STARTWERTE, nie im Code. Sie dürfen nicht veröffentlicht werden. Deshalb gibt es sie nur,
// solange die ganze Seite hinter der Anmeldung bei Netlify liegt. Wird sie öffentlich, ist die Liste von selbst leer.
let probe = { bis: 0, zu: false }
async function verschlossen(context: Context): Promise<boolean> {
  if (context.user) return true
  if (probe.bis < Date.now()) {
    let zu = false
    try {
      const ziel = context.site.url!
      const a = await fetch(ziel, { redirect: 'manual', headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(4000) })
      const weiter = a.headers.get('location')
      zu = a.status === 401 || a.status === 403 || (a.status >= 300 && a.status < 400 && !!weiter && new URL(weiter, ziel).host !== new URL(ziel).host)
    } catch (e) { console.error('Ob die Seite verschlossen ist, ließ sich nicht prüfen:', e) }
    probe = { bis: Date.now() + 300_000, zu }
  }
  return probe.zu
}

async function basis(context: Context) {
  const gepackt = Netlify.env.get('STARTWERTE')
  if (!gepackt || !(await verschlossen(context))) return { liste: [] }
  const zeilen: [string, string, string, number, number, (number | null)[]][] = JSON.parse(inflateRawSync(Buffer.from(gepackt, 'base64')).toString())
  const k = ['t', 's', 'k', 'h', 'o', 'g', 'b', 'w', 'd']
  return { liste: zeilen.map(([marke, name, nr, n, zugelassen, w]) => ({ marke, name, nr, n, art: 'innen', zugelassen: !!zugelassen, werte: Object.fromEntries(w.flatMap((x, i) => (x == null ? [] : [[k[i], x / 10]]))) })) }
}

async function angemeldet(): Promise<Konto> {
  const k = await konto()
  if (k === 'fremd') throw new Fehler(401, 'Bitte melde dich an.')
  if (k === 'unbestaetigt') throw new Fehler(403, 'Bitte bestätige zuerst deine Mail-Adresse. Der Link steht in der Mail, die du nach der Registrierung bekommen hast.')
  return k
}

async function mitName(): Promise<Konto> {
  const k = await angemeldet()
  if (!k.name) throw new Fehler(409, 'Dein Benutzername ist schon vergeben. Wähle bitte einen anderen.', { name: true })
  return k
}

const meine = async (id: string) =>
  (await sql`select belag, tempo, spin, kontrolle, stoerung, umkehr, haerte, klebrig, abstufung, bogen, gewicht, haltbar, geaendert::date::text as am from bewertungen where nutzer = ${id} order by geaendert desc`).map((z) => ({
    belag: z.belag, am: z.am, werte: Object.fromEntries(Object.entries(METRIKEN).filter(([, m]) => z[m.feld] != null).map(([k, m]) => [k, z[m.feld]])),
  }))

async function lies(req: Request): Promise<Zeile> {
  const text = await req.text()
  if (text.length > 2000) throw new Fehler(413, 'Die Anfrage ist zu groß.')
  try {
    const d = JSON.parse(text)
    if (d && typeof d === 'object' && !Array.isArray(d)) return d
  } catch {}
  throw new Fehler(400, 'Die Anfrage war unvollständig. Lade die Seite neu und versuch es noch einmal.')
}

async function bewerten(req: Request, context: Context) {
  const k = await mitName(), d = await lies(req), belag = Number(d.belag)
  const b = Number.isInteger(belag) && belag > 0 && belag < 2 ** 31 ? (await sql`select art from belaege where id = ${belag}`)[0] : null
  if (!b) throw new Fehler(404, 'Diesen Belag gibt es im Register nicht.')
  const { pflicht, frei } = bogenFuer(b.art), w: Record<string, number | null> = {}
  for (const [x, { name, feld }] of Object.entries(METRIKEN)) {
    const wert = [...pflicht, ...frei].includes(x) ? d.werte?.[x] : null
    if (wert == null) {
      if (pflicht.includes(x)) throw new Fehler(400, `Es fehlt noch: ${name}.`)
      w[feld] = null
    } else if (Number.isInteger(wert) && wert >= 0 && wert <= 10) w[feld] = wert
    else throw new Fehler(400, `${name} muss eine ganze Zahl von 0 bis 10 sein.`)
  }
  const [stand] = await sql`select count(*) filter (where erstellt > now() - interval '1 day')::int as heute, coalesce(bool_or(belag = ${belag}), false) as schon from bewertungen where nutzer = ${k.id}`
  if (!stand.schon && stand.heute >= NEU_PRO_TAG) throw new Fehler(429, `Mehr als ${NEU_PRO_TAG} neue Bewertungen am Tag gehen nicht. Mach morgen weiter.`)
  await sql`insert into bewertungen (nutzer, belag, tempo, spin, kontrolle, stoerung, umkehr, haerte, klebrig, abstufung, bogen, gewicht, haltbar)
    values (${k.id}, ${belag}, ${w.tempo}, ${w.spin}, ${w.kontrolle}, ${w.stoerung}, ${w.umkehr}, ${w.haerte}, ${w.klebrig}, ${w.abstufung}, ${w.bogen}, ${w.gewicht}, ${w.haltbar})
    on conflict (nutzer, belag) do update set tempo = excluded.tempo, spin = excluded.spin, kontrolle = excluded.kontrolle, stoerung = excluded.stoerung, umkehr = excluded.umkehr,
      haerte = excluded.haerte, klebrig = excluded.klebrig, abstufung = excluded.abstufung, bogen = excluded.bogen, gewicht = excluded.gewicht, haltbar = excluded.haltbar, geaendert = now()`
  leeren(context, 'werte')
  return privat({ belag, neu: !stand.schon, werte: (await werte(belag))[0] ?? null, meine: await meine(k.id) })
}

async function zurueckziehen(url: URL, context: Context) {
  const k = await angemeldet(), belag = Number(url.searchParams.get('belag'))
  if (!Number.isInteger(belag) || belag < 1 || belag >= 2 ** 31) throw new Fehler(400, 'Es fehlt der Belag.')
  await sql`delete from bewertungen where nutzer = ${k.id} and belag = ${belag}`
  leeren(context, 'werte')
  return privat({ belag, werte: (await werte(belag))[0] ?? null, meine: await meine(k.id) })
}

const ich = async (k: Konto) => privat(k.name ? { name: k.name, mail: k.mail, meine: await meine(k.id) } : { name: null, mail: k.mail, wunsch: k.wunsch, meine: [] })

async function benennen(req: Request) {
  const k = await angemeldet(), { name } = await lies(req)
  if (k.name) return ich(k)
  if (!nameGueltig(name)) throw new Fehler(400, 'Der Benutzername braucht 3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt, Strich oder Unterstrich.')
  const neu = await anlegen(k.id, name)
  if (!neu) throw new Fehler(409, 'Dieser Benutzername ist schon vergeben.', { name: true })
  return ich({ ...k, name: neu })
}

// Löscht erst alle Bewertungen und den Namen, danach das Konto bei Netlify. Schlägt der zweite Schritt fehl, kann man ihn wiederholen.
async function kontoLoeschen(context: Context) {
  const k = await angemeldet()
  await sql`delete from nutzer where id = ${k.id}`
  leeren(context, 'werte')
  try {
    await admin.deleteUser(k.id)
  } catch (e) {
    console.error('Konto bei Identity nicht gelöscht:', e)
    throw new Fehler(502, 'Deine Bewertungen sind gelöscht, die Anmeldung noch nicht. Versuch es in ein paar Minuten noch einmal.')
  }
  return privat({ geloescht: true })
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url), weg = `${req.method} ${url.pathname.replace(/^\/api\//, '').replace(/\/$/, '')}`
  try {
    if (req.method !== 'GET') verifyRequestOrigin(req)
    switch (weg) {
      case 'GET register': return oeffentlich(await register(), 'register', 86400)
      case 'GET werte': return oeffentlich({ werte: await werte() }, 'werte', 600)
      case 'GET basis': return privat(await basis(context))
      case 'POST name': {
        const { name } = await lies(req)
        return privat({ gueltig: nameGueltig(name), frei: nameGueltig(name) && (await nameFrei(name)) })
      }
      case 'GET ich': return await ich(await angemeldet())
      case 'POST ich': return await benennen(req)
      case 'DELETE ich': return await kontoLoeschen(context)
      case 'POST bewertung': return await bewerten(req, context)
      case 'DELETE bewertung': return await zurueckziehen(url, context)
    }
    throw new Fehler(404, 'Diese Adresse gibt es nicht.')
  } catch (e) {
    if (e instanceof Fehler) return privat({ fehler: e.message, ...e.mehr }, e.status)
    if ((e as { status?: number })?.status === 403) return privat({ fehler: 'Die Anfrage kam nicht von dieser Seite.' }, 403)
    console.error(weg, e)
    return privat({ fehler: 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.' }, 500)
  }
}

export const config: Config = {
  path: '/api/*',
  rateLimit: { windowLimit: 100, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
