import type { Config, Context } from '@netlify/functions'
import { purgeCache } from '@netlify/cache'
import { Fehler, eigeneSeite, lies, privat, verschlossen, type Zeile } from '../lib/anfrage.mts'
import { abmelden, anmelden, bestaetigen, nochmal, passwort, registrieren, vergessen } from '../lib/anmeldung.mts'
import { jetztSichern, melden, meldungErledigt, sicherungEinspielen, sicherungHolen, uebersicht, zaehlen } from '../lib/betrieb.mts'
import { sql } from '../lib/db.mts'
import { geloescht, konto, nameFrei, nameGueltig, verlaengert, type Konto } from '../lib/konto.mts'
import { gewichte, startwerte, werte } from '../lib/werte.mts'
import { ARTEN, METRIKEN, bogenFuer } from '../../public/metriken.js'
import { URTEILE, gueltig } from '../../public/motor.js'

// So viele neue Bewertungen darf ein Konto in 24 Stunden abgeben. Ändern geht immer.
const NEU_PRO_TAG = 40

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

// Die Startwerte dürfen nicht veröffentlicht werden. Deshalb gibt es sie nur, solange die ganze Seite hinter der Anmeldung bei Netlify liegt. Wird sie öffentlich, ist die Liste von selbst leer.
const basis = async (context: Context) => ({ liste: Netlify.env.has('STARTWERTE') && (await verschlossen(context)) ? startwerte() : [] })

async function angemeldet(req: Request): Promise<Konto> {
  const k = await konto(req)
  if (!k) throw new Fehler(401, 'Bitte melde dich an.')
  return k
}

const meine = async (id: string) =>
  (await sql`select belag, tempo, spin, kontrolle, stoerung, umkehr, haerte, klebrig, abstufung, bogen, gewicht, haltbar, (geaendert at time zone 'Europe/Berlin')::date::text as am from bewertungen where nutzer = ${id} order by geaendert desc`).map((z) => ({
    belag: z.belag, am: z.am, werte: Object.fromEntries(Object.entries(METRIKEN).filter(([, m]) => z[m.feld] != null).map(([k, m]) => [k, z[m.feld]])),
  }))

const tests = async (id: string) =>
  (await sql`select belag, seite, zufrieden, urteil::text as urteil, (geaendert at time zone 'Europe/Berlin')::date::text as am from rueckmeldungen where nutzer = ${id} order by geaendert desc`).map((z) => ({ ...z, urteil: JSON.parse(z.urteil) }))

async function bewerten(req: Request, context: Context) {
  const k = await angemeldet(req), d = await lies(req), belag = Number(d.belag)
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

async function zurueckziehen(req: Request, url: URL, context: Context) {
  const k = await angemeldet(req), belag = Number(url.searchParams.get('belag'))
  if (!Number.isInteger(belag) || belag < 1 || belag >= 2 ** 31) throw new Fehler(400, 'Es fehlt der Belag.')
  await sql`delete from bewertungen where nutzer = ${k.id} and belag = ${belag}`
  leeren(context, 'werte')
  return privat({ belag, werte: (await werte(belag))[0] ?? null, meine: await meine(k.id) })
}

// Rückmeldung nach dem Testen: wie zufrieden, was zu viel oder zu wenig war, und der Fragebogen, aus dem der Vorschlag kam.
async function rueckmelden(req: Request, context: Context) {
  const k = await angemeldet(req), d = await lies(req), belag = Number(d.belag), seite = d.seite, zufrieden = d.zufrieden, urteil: Record<string, number> = {}
  const art = async (id: number) => (Number.isInteger(id) && id > 0 && id < 2 ** 31 ? (await sql`select art from belaege where id = ${id}`)[0]?.art : null)
  if ((await art(belag)) !== 'innen') throw new Fehler(404, 'Für diesen Belag gibt es keine Rückmeldung.')
  if (seite !== 'v' && seite !== 'r') throw new Fehler(400, 'Es fehlt die Schlägerseite.')
  if (!Number.isInteger(zufrieden) || zufrieden < 0 || zufrieden > 10) throw new Fehler(400, 'Sag noch, wie zufrieden du bist, von 0 bis 10.')
  for (const [a, u] of Object.entries(d.urteil ?? {})) {
    if (!Object.hasOwn(URTEILE, a) || ![-1, 0, 1].includes(u as number)) throw new Fehler(400, 'Eine Angabe zur Rückmeldung passt nicht.')
    urteil[a] = u as number
  }
  const [stand] = await sql`select count(*) filter (where erstellt > now() - interval '1 day')::int as heute, coalesce(bool_or(belag = ${belag} and seite = ${seite}), false) as schon from rueckmeldungen where nutzer = ${k.id}`
  if (stand.schon && d.antworten == null) await sql`update rueckmeldungen set zufrieden = ${zufrieden}, urteil = ${JSON.stringify(urteil)}::jsonb, geaendert = now() where nutzer = ${k.id} and belag = ${belag} and seite = ${seite}`
  else {
    if (!gueltig(d.antworten)) throw new Fehler(400, 'Zu dieser Rückmeldung fehlt der Fragebogen. Füll ihn aus und versuch es noch einmal.')
    if (!stand.schon && stand.heute >= NEU_PRO_TAG) throw new Fehler(429, `Mehr als ${NEU_PRO_TAG} Rückmeldungen am Tag gehen nicht. Mach morgen weiter.`)
    const vorher = Number(d.vorher) !== belag && (await art(Number(d.vorher))) ? Number(d.vorher) : null, name = vorher == null && typeof d.vorherName === 'string' ? d.vorherName.slice(0, 80) : null
    await sql`insert into rueckmeldungen (nutzer, belag, seite, zufrieden, urteil, antworten, vorher, vorher_name)
      values (${k.id}, ${belag}, ${seite}, ${zufrieden}, ${JSON.stringify(urteil)}::jsonb, ${JSON.stringify(d.antworten)}::jsonb, ${vorher}, ${name})
      on conflict (nutzer, belag, seite) do update set zufrieden = excluded.zufrieden, urteil = excluded.urteil, antworten = excluded.antworten, vorher = excluded.vorher, vorher_name = excluded.vorher_name, geaendert = now()`
  }
  leeren(context, 'werte')
  return privat({ neu: !stand.schon, tests: await tests(k.id), gewichte: await gewichte() })
}

async function rueckmeldungLoeschen(req: Request, url: URL, context: Context) {
  const k = await angemeldet(req), belag = Number(url.searchParams.get('belag')), seite = url.searchParams.get('seite')
  if (!Number.isInteger(belag) || belag < 1 || belag >= 2 ** 31 || (seite !== 'v' && seite !== 'r')) throw new Fehler(400, 'Es fehlt der Belag oder die Seite.')
  await sql`delete from rueckmeldungen where nutzer = ${k.id} and belag = ${belag} and seite = ${seite}`
  leeren(context, 'werte')
  return privat({ tests: await tests(k.id), gewichte: await gewichte() })
}

// Wer angemeldet ist. Bei jedem Besuch gilt die Anmeldung wieder 30 Tage.
async function ich(req: Request) {
  const k = await angemeldet(req)
  return privat({ name: k.name, mail: k.mail, seit: k.seit, ...(k.betreiber && { betreiber: true }), meine: await meine(k.id), tests: await tests(k.id) }, 200, { 'Set-Cookie': verlaengert(req) })
}

// Alles, was zu einem Konto in der Datenbank steht, zum Herunterladen (Art. 15 und 20 DSGVO)
async function daten(req: Request) {
  const k = await angemeldet(req)
  const [bewertungen, rueckmeldungen] = await Promise.all([
    sql`select b.marke, b.name, to_jsonb(w) - 'nutzer' - 'belag' as z from bewertungen w join belaege b on b.id = w.belag where w.nutzer = ${k.id} order by w.erstellt`,
    sql`select b.marke, b.name, to_jsonb(w) - 'nutzer' - 'belag' as z from rueckmeldungen w join belaege b on b.id = w.belag where w.nutzer = ${k.id} order by w.erstellt`,
  ])
  const flach = (l: Zeile[]) => l.map((x) => ({ belag: `${x.marke} ${x.name}`, ...(typeof x.z === 'string' ? JSON.parse(x.z) : x.z) }))
  const alles = { stand: new Date().toISOString(), konto: { kennung: k.id, benutzername: k.name, mail: k.mail, angelegt: k.seit }, bewertungen: flach(bewertungen), rueckmeldungen: flach(rueckmeldungen) }
  return new Response(JSON.stringify(alles, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="belagfinder-meine-daten.json"', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
}

// Mit dem Konto verschwinden Bewertungen, Rückmeldungen, Anmeldungen und Links, dafür sorgt die Datenbank.
async function kontoLoeschen(req: Request, context: Context) {
  const k = await angemeldet(req)
  await sql`with weg as (delete from nutzer where id = ${k.id} returning id) insert into geloescht (id) select id from weg on conflict do nothing`
  leeren(context, 'werte')
  return privat({ geloescht: true }, 200, { 'Set-Cookie': geloescht })
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url), weg = `${req.method} ${url.pathname.replace(/^\/api\//, '').replace(/\/$/, '')}`
  try {
    if (req.method !== 'GET') eigeneSeite(req)
    switch (weg) {
      case 'GET register': return oeffentlich(await register(), 'register', 86400)
      case 'GET werte': {
        const [w, g] = await Promise.all([werte(), gewichte()])
        return oeffentlich({ werte: w, gewichte: g }, 'werte', 600)
      }
      case 'GET basis': return privat(await basis(context))
      case 'POST name': {
        const { name } = await lies(req)
        return privat({ gueltig: nameGueltig(name), frei: nameGueltig(name) && (await nameFrei(name, await verschlossen(context))) })
      }
      case 'POST konto/neu': return await registrieren(req, context)
      case 'POST konto/nochmal': return await nochmal(req, context)
      case 'POST konto/bestaetigen': return await bestaetigen(req, context)
      case 'POST konto/anmelden': return await anmelden(req)
      case 'POST konto/abmelden': return await abmelden(req)
      case 'POST konto/vergessen': return await vergessen(req, context)
      case 'POST konto/passwort': return await passwort(req, context)
      case 'GET ich': return await ich(req)
      case 'GET daten': return await daten(req)
      case 'DELETE ich': return await kontoLoeschen(req, context)
      case 'POST bewertung': return await bewerten(req, context)
      case 'DELETE bewertung': return await zurueckziehen(req, url, context)
      case 'POST rueckmeldung': return await rueckmelden(req, context)
      case 'POST meldung': return await melden(req, context)
      case 'POST zaehlen': return await zaehlen(req)
      case 'GET betrieb': return await uebersicht(req, context)
      case 'POST betrieb/meldung': return await meldungErledigt(req)
      case 'POST betrieb/sichern': return await jetztSichern(req)
      case 'POST betrieb/sicherung': return await sicherungHolen(req)
      case 'POST betrieb/einspielen': {
        const antwort = await sicherungEinspielen(req)
        for (const m of ['register', 'werte']) leeren(context, m)
        return antwort
      }
      case 'DELETE rueckmeldung': return await rueckmeldungLoeschen(req, url, context)
    }
    throw new Fehler(404, 'Diese Adresse gibt es nicht.')
  } catch (e) {
    if (e instanceof Fehler) return privat({ fehler: e.message, ...e.mehr }, e.status)
    console.error(weg, e)
    return privat({ fehler: 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.' }, 500)
  }
}

export const config: Config = {
  path: '/api/*',
  excludedPath: '/api/karte',
  rateLimit: { windowLimit: 100, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
