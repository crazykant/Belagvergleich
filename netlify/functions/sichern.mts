import type { Config } from '@netlify/functions'
import { raeumeAuf, sichere } from '../lib/sicherung.mts'

// Räumt auf, legt eine Sicherung an und spielt sie zur Probe ein.
export default async () => {
  await raeumeAuf()
  const s = await sichere()
  console.log(`Sicherung ${s.datei}: ${s.zeilen} Zeilen, ${Math.round(s.bytes / 1024)} KB. ${s.mangel ? `Die Probe ist GESCHEITERT: ${s.mangel}` : 'Die Probe hat geklappt.'}`)
}

// Jeden Sonntag um 3:17 Uhr UTC
export const config: Config = { schedule: '17 3 * * 0' }
