import type { Config } from '@netlify/functions'
import { neueKarte } from '../lib/karte.mts'

// Eigene Funktion, damit für neue Konten eine strengere Grenze gilt als für den Rest der Seite.
export default async () => {
  try {
    return Response.json(await neueKarte(), { headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
  } catch (e) {
    console.error('Karte:', e)
    return Response.json({ fehler: 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.' }, { status: 500 })
  }
}

export const config: Config = {
  path: '/api/karte',
  method: 'POST',
  rateLimit: { windowLimit: 10, windowSize: 180, aggregateBy: ['ip', 'domain'] },
}
