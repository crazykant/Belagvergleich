// Bewertungen, Startwerte und Gewichte aus der Datenbank
import { inflateRawSync } from 'node:zlib'
import { METRIKEN } from '../../public/metriken.js'
import { vorbereiten } from '../../public/motor.js'
import { verteile } from '../../public/werte.js'
import { umwelt } from './anfrage.mts'
import { sql } from './db.mts'

type Zeile = Record<string, any>
export interface Gewichte { fassung: number; faktor: Record<string, number>; start: Record<string, number>; zahl: number; am: string | null }

const rund = (z: Zeile) => {
  const aus: Zeile = { id: z.id, n: z.n }
  for (const [k, { feld }] of Object.entries(METRIKEN)) if (z[feld] != null) aus[k] = [z[feld], z[`${feld}_n`]]
  return aus
}

// Durchschnitt und Zahl der Angaben je Metrik, für einen Belag oder für alle
export const werte = async (belag: number | null = null) =>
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

// Startwerte stehen gepackt in der Umgebungsvariable STARTWERTE, nie im Code.
export function startwerte() {
  const gepackt = umwelt('STARTWERTE')
  if (!gepackt) return []
  const zeilen: [string, string, string, number, number, (number | null)[]][] = JSON.parse(inflateRawSync(Buffer.from(gepackt, 'base64')).toString())
  const k = ['t', 's', 'k', 'h', 'o', 'g', 'b', 'w', 'd']
  return zeilen.map(([marke, name, nr, n, zugelassen, w]) => ({ marke, name, nr, n, art: 'innen', zugelassen: !!zugelassen, werte: Object.fromEntries(w.flatMap((x, i) => (x == null ? [] : [[k[i], x / 10]]))) as Record<string, number> }))
}

// Die jüngste Fassung der gelernten Gewichte und die Zahl der Rückmeldungen
export async function gewichte(): Promise<Gewichte> {
  const [g] = await sql`select (select count(*)::int from rueckmeldungen) as zahl, x.fassung, x.faktor::text as faktor, x.start::text as start, x.erstellt::date::text as am
    from (select 1) eins left join lateral (select * from gewichte order by fassung desc limit 1) x on true`
  return { fassung: g.fassung ?? 0, faktor: JSON.parse(g.faktor ?? '{}'), start: JSON.parse(g.start ?? '{}'), zahl: g.zahl, am: g.am }
}

// Alle Beläge mit Werten, genau so zusammengesetzt wie auf der Seite. Nur für Rechnungen auf dem Server.
export async function belagliste() {
  const [zeilen, w] = await Promise.all([sql`select id, marke, name, art, array_to_string(nr, ', ') as nr, zugelassen from belaege`, werte()])
  const nach = new Map(w.map((z) => [z.id, z]))
  const alle: Zeile[] = verteile(zeilen.map((z) => ({ ...z, voll: `${z.marke} ${z.name}`, z: nach.get(z.id) ?? null, v: {} })) as any, startwerte())
  vorbereiten(alle.filter((r) => r.n > 0))
  return alle
}
