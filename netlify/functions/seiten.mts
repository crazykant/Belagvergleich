import type { Config, Context } from '@netlify/functions'
import { ARTEN, GENUG, METRIKEN } from '../../public/metriken.js'
import { umwelt } from '../lib/anfrage.mts'
import { sql } from '../lib/db.mts'
import { adresse, esc, seite } from '../lib/geruest.mjs'
import { werte } from '../lib/werte.mts'

// Das Register als fertige Seiten: /belaege, /belaege/donic und die Sitemap dazu.
// Hier stehen nur die Zulassungsliste und Durchschnitte der Mitglieder. Startwerte kommen hier nie vor.
type Zeile = Record<string, any>
const tsd = (n: number) => n.toLocaleString('de-DE')
const datum = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const zahl = (x: number) => x.toFixed(1).replace('.', ',')

const antwort = (test: boolean, text: string, typ: string, status = 200) =>
  new Response(text, {
    status,
    headers: {
      'Content-Type': `${typ}; charset=utf-8`,
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      'Strict-Transport-Security': 'max-age=31536000', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...(umwelt('OEFFENTLICH') === 'ja' && !test ? {} : { 'X-Robots-Tag': 'noindex' }),
      ...(status === 200 ? { 'Cache-Control': 'public, max-age=0, must-revalidate', 'Netlify-CDN-Cache-Control': 'public, durable, max-age=86400, stale-while-revalidate=3600', 'Netlify-Cache-Tag': 'register,werte' } : { 'Cache-Control': 'no-store' }),
    },
  })

// Kurz im Speicher, damit auch massenhafte Aufrufe erfundener Adressen die Datenbank nicht erreichen
let vorrat: { bis: number; marken: Map<string, Zeile[]>; zahl: number; am: string } | null = null
async function register() {
  if (vorrat && vorrat.bis > Date.now()) return vorrat
  const [zeilen, stand] = await Promise.all([
    sql`select id, marke, name, art, array_to_string(nr, ', ') as nr from belaege where zugelassen order by lower(marke), name !~ '^[[:alnum:]]', lower(name)`,
    sql`select (max(stand) filter (where erfolg))::text as stand from abgleiche`,
  ])
  const marken = new Map<string, Zeile[]>()
  for (const z of zeilen) marken.set(z.marke, [...(marken.get(z.marke) ?? []), z])
  return (vorrat = { bis: Date.now() + 300_000, marken, zahl: zeilen.length, am: datum(stand[0].stand) })
}

export default async (req: Request, context: Context) => {
  const test = !['production', 'dev', undefined].includes(context.deploy?.context), url = (context.site?.url ?? new URL(req.url).origin).replace(/^http:\/\/(?!localhost)/, 'https://').replace(/\/$/, ''), pfad = new URL(req.url).pathname.replace(/\/$/, '')
  try {
    const { marken, zahl: alle, am } = await register(), nach = new Map([...marken.keys()].map((m) => [adresse(m), m]))
    if (pfad === '/sitemap.xml') {
      // Marken mit weniger als 5 Belägen sind erreichbar, stehen aber nicht in der Sitemap: Für eine Suche geben sie zu wenig her.
      const wege = ['/', '/ratgeber', '/ueber', '/kontakt', '/belaege', ...[...nach].filter(([, m]) => marken.get(m)!.length >= 5).map(([a]) => '/belaege/' + a)]
      return antwort(test, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${wege.map((w) => `<url><loc>${url}${w}</loc></url>`).join('\n')}\n</urlset>\n`, 'application/xml')
    }
    if (pfad === '/belaege') {
      const inhalt = `<h1>Zugelassene Tischtennisbeläge nach Marken</h1>
<p>${tsd(alle)} Beläge von ${marken.size} Marken stehen auf der Zulassungsliste der ITTF, Stand ${am}. Nur diese Beläge sind im Punktspiel erlaubt.</p>
<ul class="marken">${[...marken].map(([m, l]) => `<li><a href="/belaege/${adresse(m)}">${esc(m)}</a> <span>${l.length}</span></li>`).join('')}</ul>`
      return antwort(test, seite({ titel: 'Zugelassene Tischtennisbeläge nach Marken', kurz: `Alle ${tsd(alle)} von der ITTF zugelassenen Tischtennisbeläge, sortiert nach ${marken.size} Marken. Stand ${am}.`, pfad, url, test, inhalt }), 'text/html')
    }
    const marke = nach.get(pfad.slice('/belaege/'.length))
    if (!marke) return antwort(test, seite({ titel: 'Diese Marke steht nicht im Register', kurz: 'Zur Übersicht aller Marken mit zugelassenen Tischtennisbelägen.', pfad: '/belaege', url, test, inhalt: '<h1>Diese Marke steht nicht im Register</h1>\n<p>Vielleicht ist die Adresse vertippt, oder keiner ihrer Beläge ist mehr zugelassen.</p>\n<p><a class="btn" href="/belaege">Alle Marken ansehen</a></p>' }), 'text/html', 404)
    const liste = marken.get(marke)!, w = new Map((await werte()).map((x) => [x.id, x])), arten = Object.entries(ARTEN).filter(([a]) => liste.some((z) => z.art === a))
    const inhalt = `<h1>Beläge von ${esc(marke)}</h1>
<p>Von ${esc(marke)} ${liste.length === 1 ? 'steht ein Belag' : `stehen ${tsd(liste.length)} Beläge`} auf der Zulassungsliste der ITTF, Stand ${am}: ${arten.map(([a, n]) => `${liste.filter((z) => z.art === a).length} ${a === 'innen' ? 'mit Noppen innen' : a === 'anti' ? 'Anti' : 'mit ' + n.replace('kurze/mittlere', 'kurzen oder mittleren').replace('lange', 'langen')}`).join(', ')}.</p>
${arten.map(([a, n]) => `<h2>${n[0].toUpperCase() + n.slice(1)}</h2>\n<ul class="register">${liste.filter((z) => z.art === a).map((z) => { const x = w.get(z.id) as Zeile | undefined, mehr = [z.nr && 'ITTF-Nummer ' + esc(z.nr), x && x.n >= GENUG && `${['t', 's', 'k'].filter((k) => x[k]).map((k) => `${METRIKEN[k as 't'].name} ${zahl(x[k][0])}`).join(', ')} aus ${x.n} Bewertungen`].filter(Boolean).join(', '); return `<li><b>${esc(z.name)}</b>${mehr && `<span>${mehr}</span>`}<a href="/#bewerten/${z.id}">Bewerten</a></li>` }).join('')}</ul>`).join('\n')}
<p><a class="btn" href="/#fragen">Welcher Belag passt zu dir?</a></p>`
    return antwort(test, seite({ titel: `Beläge von ${marke}: Liste der zugelassenen Beläge`, kurz: `${liste.length === 1 ? 'Ein Belag' : `Alle ${liste.length} Beläge`} von ${marke} auf der Zulassungsliste der ITTF, mit Nummer und Belagart. Stand ${am}.`, pfad, url, pfade: [['Beläge nach Marken', '/belaege']], test, inhalt }), 'text/html')
  } catch (e) {
    console.error('Seiten:', e)
    return antwort(test, 'Das Register ist gerade nicht erreichbar. Versuch es in ein paar Minuten noch einmal.', 'text/plain', 503)
  }
}

export const config: Config = { path: ['/belaege', '/belaege/', '/belaege/:marke', '/sitemap.xml'] }
