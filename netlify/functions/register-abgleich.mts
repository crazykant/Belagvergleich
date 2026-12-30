import type { Config } from '@netlify/functions'
import { purgeCache } from '@netlify/cache'
import { ausGithub, ausPdf, einspielen, letzterStand, melde, type Bericht, type Liste } from '../lib/abgleich.mts'

const PDF = (stand: string) => `https://www.tischtennis.de/fileadmin/documents/Satzungen_Ordnungen/Zulassung/${stand}_LARC.pdf`
const GITHUB = 'https://raw.githubusercontent.com/etbuti/ittf-larc-offline-check/main/LARC_Check.html'

// Die letzten zwei Quartalsanfänge, der jüngere zuerst
const quartale = (heute: Date) => [0, 1].map((n) => new Date(Date.UTC(heute.getUTCFullYear(), Math.floor(heute.getUTCMonth() / 3) * 3 - n * 3, 1)).toISOString().slice(0, 10))

async function vomDttb(): Promise<Liste | null> {
  const bisher = await letzterStand('dttb')
  for (const stand of quartale(new Date()).filter((s) => s > bisher)) {
    const a = await fetch(PDF(stand), { signal: AbortSignal.timeout(12000) })
    if (a.status === 404) continue // noch nicht erschienen
    if (!a.ok) throw new Error(`DTTB antwortet mit ${a.status}`)
    const liste = await ausPdf(new Uint8Array(await a.arrayBuffer()))
    if (liste.stand !== stand) throw new Error(`Im PDF vom ${stand} steht das Datum ${liste.stand}`)
    return liste
  }
  return null
}

async function vonGithub(): Promise<Liste | null> {
  const a = await fetch(GITHUB, { signal: AbortSignal.timeout(8000) })
  if (!a.ok) throw new Error(`GitHub antwortet mit ${a.status}`)
  const liste = ausGithub(await a.text())
  return liste.stand > (await letzterStand('github')) ? liste : null
}

export default async () => {
  const heute = new Date().toISOString().slice(0, 10), berichte: Bericht[] = []
  // Eine kaputte Quelle hält die andere nicht auf.
  for (const [quelle, hole] of [['dttb', vomDttb], ['github', vonGithub]] as const) {
    try {
      const liste = await hole()
      berichte.push(liste ? await einspielen(liste) : await melde({ quelle, stand: await letzterStand(quelle), erfolg: true, neu: 0, entfallen: 0, meldung: 'Keine neuere Liste' }))
    } catch (e) {
      console.error(quelle, e)
      berichte.push(await melde({ quelle, stand: heute, erfolg: false, neu: 0, entfallen: 0, meldung: String((e as Error)?.message ?? e).slice(0, 500) }))
    }
  }
  for (const b of berichte) console.log(`${b.quelle}, Stand ${b.stand}: ${b.erfolg ? `${b.neu} neu, ${b.entfallen} entfallen` : 'FEHLER'}. ${b.meldung.slice(0, 1500)}`)
  await purgeCache({ tags: ['register'] }).catch((e) => console.error('Zwischenspeicher nicht geleert:', e))
}

// Am 5. jedes Monats um 5:23 Uhr UTC. Der DTTB veröffentlicht zum Quartalsanfang, der freie Abgleich unregelmäßig.
export const config: Config = { schedule: '23 5 5 * *' }
