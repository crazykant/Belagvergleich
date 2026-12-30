import type { Config } from '@netlify/functions'
import { purgeCache } from '@netlify/cache'
import { sql } from '../lib/db.mts'
import { nachstellen } from '../lib/lernen.mts'

// Stellt die Gewichte des Finders anhand der Rückmeldungen nach und räumt benutzte Eintrittskarten weg.
export default async () => {
  await sql`delete from karten where benutzt < now() - interval '1 day'`
  const { bericht, neu } = await nachstellen()
  console.log(bericht)
  if (neu) await purgeCache({ tags: ['werte'] }).catch((e) => console.error('Zwischenspeicher nicht geleert:', e))
}

// Jeden Montag um 4:41 Uhr UTC. Unter 30 Rückmeldungen passiert nichts.
export const config: Config = { schedule: '41 4 * * 1' }
