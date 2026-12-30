// Nachrichten der Besucher, Zählung ohne Personen und die Übersicht für den Betreiber
import type { Context } from '@netlify/functions'
import { ANLASS } from '../../public/anlass.js'
import { alleFragen } from '../../public/motor.js'
import { GENUG } from '../../public/metriken.js'
import { alsMail } from '../../public/regeln.js'
import { pruefePasswort } from './anmeldung.mts'
import { Fehler, lies, privat, verschlossen } from './anfrage.mts'
import { sql } from './db.mts'
import { pruefeKarte } from './karte.mts'
import { konto, zaehle, zuViel } from './konto.mts'
import { neueNachricht, verschicke, versandBereit } from './mail.mts'
import { holeSicherung, sichere, spieleEin } from './sicherung.mts'

const wort = (x: unknown) => (typeof x === 'string' ? x.trim() : '')

// ---------- Nachrichten über „Kontakt“
export async function melden(req: Request, context: Context) {
  const d = await lies(req, 6000), text = wort(d.text), mail = wort(d.mail), art = wort(d.art), belag = Number(d.belag) || null
  if (!Object.hasOwn(ANLASS, art)) throw new Fehler(400, 'Sag noch, worum es geht.', { feld: 'art' })
  if (text.length < 5) throw new Fehler(400, 'Schreib bitte ein paar Worte dazu.', { feld: 'text' })
  if (text.length > 2000) throw new Fehler(400, 'Das ist zu lang. Höchstens 2.000 Zeichen gehen.', { feld: 'text' })
  if (mail && !alsMail(mail)) throw new Fehler(400, 'Diese Mail-Adresse stimmt nicht.', { feld: 'mail' })
  const grund = d.falle !== '' ? 'Honigtopf' : await pruefeKarte(d.karte)
  if (grund) { console.warn('Nachricht abgelehnt:', grund); throw new Fehler(400, 'Die Nachricht kam nicht an. Lade die Seite neu und versuch es noch einmal.') }
  const [stand] = await sql`select count(*)::int as n from meldungen where erstellt > now() - interval '1 day'`
  if (stand.n >= 200) throw new Fehler(429, 'Heute sind schon sehr viele Nachrichten angekommen. Versuch es bitte morgen noch einmal.')
  const [b] = belag && belag > 0 && belag < 2 ** 31 ? await sql`select id, marke, name from belaege where id = ${belag}` : []
  await sql`insert into meldungen (art, belag, text, mail) values (${art}, ${b?.id ?? null}, ${text}, ${mail || null})`
  if (versandBereit()) context.waitUntil((async () => { // höchstens drei Hinweise in der Stunde
    const [chef] = await sql`select mail from nutzer where betreiber and mail is not null`
    if (!chef || (await zuViel(chef.mail, 'hinweis', 60, 3))) return
    await zaehle(chef.mail, 'hinweis'); await verschicke(chef.mail, neueNachricht(new URL(req.url).origin, ANLASS[art as keyof typeof ANLASS][0], b ? `${b.marke} ${b.name}` : '', text))
  })().catch((e) => console.error('Hinweis nicht verschickt:', e)))
  return privat({ ok: true })
}

// ---------- Zählung: Der Browser schickt am Ende eines Besuchs, was darin vorkam. Gespeichert wird je Tag und Ereignis nur eine Zahl.
const EREIGNISSE = new Set(['besuch', 'link', 'ergebnis', 'test', 'geteilt', 'gedruckt', ...['fragen', 'ergebnis', 'vergleich', 'bewerten', 'erklaerung', 'konto'].map((x) => 'seite:' + x), ...alleFragen().map(([id]) => 'antwort:' + id), 'antwort:belag'])
export async function zaehlen(req: Request) {
  const { e } = await lies(req, 4000), was = [...new Set(Array.isArray(e) ? e : [])].filter((x): x is string => EREIGNISSE.has(x as string))
  if (was.length) await sql`insert into zaehler (tag, was, zahl) select (now() at time zone 'Europe/Berlin')::date, x, 1 from unnest(${was}::text[]) x order by x on conflict (tag, was) do update set zahl = zaehler.zahl + 1`
  return privat({ ok: true })
}

// ---------- Übersicht. Für alle anderen sieht es so aus, als gäbe es sie nicht.
async function betreiber(req: Request) {
  const k = await konto(req)
  if (!k?.betreiber) throw new Fehler(404, 'Diese Adresse gibt es nicht.')
  return k
}

export async function uebersicht(req: Request, context: Context) {
  await betreiber(req)
  const [[zahlen], meldungen, konten, besuche, ereignisse, sicherungen, [register], [gewichte]] = await Promise.all([
    sql`select (select count(*)::int from nutzer where bestaetigt is not null) as konten, (select count(*)::int from nutzer where bestaetigt > now() - interval '7 days') as konten_neu,
      (select count(*)::int from bewertungen) as bewertungen, (select count(*)::int from bewertungen where erstellt > now() - interval '7 days') as bewertungen_neu,
      (select count(*)::int from rueckmeldungen) as rueckmeldungen, (select count(distinct belag)::int from bewertungen) as bewertet,
      (select count(*)::int from (select 1 from bewertungen w join belaege b on b.id = w.belag where b.art = 'innen' and b.zugelassen group by belag having count(*) >= ${GENUG}) x) as reif`,
    sql`select m.id, m.art, m.belag, b.marke || ' ' || b.name as name, m.text, m.mail, (m.erstellt at time zone 'Europe/Berlin')::date::text as am, m.erledigt is not null as erledigt
      from meldungen m left join belaege b on b.id = m.belag order by m.erledigt is not null, m.erstellt desc limit 100`,
    sql`select n.name, n.mail, (n.erstellt at time zone 'Europe/Berlin')::date::text as am, n.bestaetigt is not null as bestaetigt, n.betreiber, (select count(*)::int from bewertungen w where w.nutzer = n.id) as bewertungen,
      (select (max(s.zuletzt) at time zone 'Europe/Berlin')::date::text from sitzungen s where s.nutzer = n.id) as zuletzt from nutzer n order by n.erstellt desc limit 200`,
    sql`select t::date::text as tag, coalesce(z.zahl, 0)::int as zahl from generate_series((now() at time zone 'Europe/Berlin')::date - 29, (now() at time zone 'Europe/Berlin')::date, interval '1 day') t left join zaehler z on z.tag = t::date and z.was = 'besuch' order by t`,
    sql`select was, sum(zahl)::int as zahl from zaehler where tag > (now() at time zone 'Europe/Berlin')::date - 30 group by was`,
    sql`select datei, zeilen, bytes, mangel, (erstellt at time zone 'Europe/Berlin')::date::text as am, to_char(erstellt at time zone 'Europe/Berlin', 'FMHH24:MI') as um from sicherungen order by erstellt desc`,
    sql`select (max(stand) filter (where erfolg))::text as stand, (max(gelaufen) filter (where erfolg))::date::text as geprueft, (select meldung from abgleiche where not erfolg and gelaufen > now() - interval '40 days' order by gelaufen desc limit 1) as mangel from abgleiche`,
    sql`select count(*)::int as fassungen, max(erstellt)::date::text as am from gewichte`,
  ])
  return privat({ zahlen, meldungen, konten, besuche, ereignisse: Object.fromEntries(ereignisse.map((z) => [z.was, z.zahl])), sicherungen, register, gewichte, mail: versandBereit(), verschlossen: await verschlossen(context) })
}

export async function meldungErledigt(req: Request) {
  await betreiber(req)
  const d = await lies(req), id = Number(d.id)
  if (!Number.isInteger(id)) throw new Fehler(400, 'Es fehlt die Nachricht.')
  if (d.loeschen) await sql`delete from meldungen where id = ${id}`
  else await sql`update meldungen set erledigt = case when ${!!d.erledigt}::boolean then coalesce(erledigt, now()) end where id = ${id}`
  return privat({ ok: true })
}

export async function jetztSichern(req: Request) {
  await betreiber(req)
  const [letzte] = await sql`select 1 from sicherungen where erstellt > now() - interval '1 minute'`
  if (letzte) throw new Fehler(429, 'Die letzte Sicherung ist noch keine Minute alt.')
  return privat(await sichere())
}

// Herunterladen und Einspielen betrifft die Daten aller Mitglieder, deshalb fragt der Server noch einmal nach dem Passwort.
export async function sicherungHolen(req: Request) {
  const k = await betreiber(req), d = await lies(req)
  await pruefePasswort(k.id, k.mail, d.pw, 'pw')
  const datei = await holeSicherung(wort(d.datei))
  if (!datei) throw new Fehler(404, 'Diese Sicherung gibt es nicht mehr.')
  return new Response(new Uint8Array(datei), { headers: { 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="${wort(d.datei)}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
}
export async function sicherungEinspielen(req: Request) {
  const k = await betreiber(req), d = await lies(req)
  await pruefePasswort(k.id, k.mail, d.pw, 'pw')
  const datei = await holeSicherung(wort(d.datei))
  if (!datei) throw new Fehler(404, 'Diese Sicherung gibt es nicht mehr.')
  const vorher = await sichere() // Falls es ein Irrtum war, gibt es den Stand von eben noch.
  await spieleEin(datei)
  return privat({ ok: true, vorher: vorher.datei })
}
