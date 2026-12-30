// Was alle Schnittstellen brauchen: Anfragen lesen, antworten, Fehler melden
import type { Context } from '@netlify/functions'

export type Zeile = Record<string, any>

export class Fehler extends Error {
  constructor(public status: number, text: string, public mehr: object = {}) { super(text) }
}

export const privat = (daten: unknown, status = 200, kopf: Record<string, string> = {}) =>
  Response.json(daten, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...kopf } })

export async function lies(req: Request, grenze = 2000): Promise<Zeile> {
  const text = await req.text()
  if (text.length > grenze) throw new Fehler(413, 'Die Anfrage ist zu groß.')
  try {
    const d = JSON.parse(text)
    if (d && typeof d === 'object' && !Array.isArray(d)) return d
  } catch {}
  throw new Fehler(400, 'Die Anfrage war unvollständig. Lade die Seite neu und versuch es noch einmal.')
}

// Ändernde Anfragen nimmt der Server nur von der eigenen Seite an. Den Absender setzt der Browser, fremde Seiten können ihn nicht fälschen.
export function eigeneSeite(req: Request) {
  const von = req.headers.get('origin')
  if (!von || !URL.canParse(von) || new URL(von).host !== new URL(req.url).host) throw new Fehler(403, 'Die Anfrage kam nicht von dieser Seite.')
}

export const umwelt = (name: string) => globalThis.Netlify?.env.get(name) ?? process.env[name]

// Liegt die ganze Seite hinter der Anmeldung bei Netlify? Davon hängt ab, ob es Startwerte gibt und ob Mails ersatzweise auf der Seite erscheinen.
// Steht OEFFENTLICH auf ja, lautet die Antwort immer nein, egal wer fragt.
let probe = { bis: 0, zu: false }
export async function verschlossen(context: Context): Promise<boolean> {
  if (umwelt('OEFFENTLICH') === 'ja') return false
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
