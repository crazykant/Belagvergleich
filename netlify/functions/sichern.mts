import type { Config } from '@netlify/functions'
import { raeumeAuf, sichere } from '../lib/sicherung.mts'

// Räumt jeden Tag auf. Sonntags legt die Funktion außerdem eine Sicherung an und spielt sie zur Probe ein.
export default async () => {
  await raeumeAuf()
  if (new Date().getUTCDay() !== 0) return
  const s = await sichere()
  console.log(`Sicherung ${s.datei}: ${s.zeilen} Zeilen, ${Math.round(s.bytes / 1024)} KB. ${s.mangel ? `Die Probe ist GESCHEITERT: ${s.mangel}` : 'Die Probe hat geklappt.'}`)
}

// Jeden Tag um 3:17 Uhr UTC
export const config: Config = { schedule: '17 3 * * *' }
