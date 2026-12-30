// Konto anlegen, Adresse bestätigen, anmelden, Passwort zurücksetzen. Alles unter /api/konto/…
import type { Context } from '@netlify/functions'
import { nameMangel, pwMangel, wegwerf } from '../../public/regeln.js'
import { Fehler, lies, privat, verschlossen } from './anfrage.mts'
import { sql } from './db.mts'
import { pruefeKarte } from './karte.mts'
import { geloescht, konto, meldeAb, meldeAn, meldeAndereAb, nameFrei, pruefsumme, stimmt, vergiss, verschluessle, zaehle, zufall, zuViel } from './konto.mts'
import { neuesPasswort, passwortGeaendert, schonDa, verschicke, versandBereit, willkommen, type Brief } from './mail.mts'

const GILT = { bestaetigen: '2 days', passwort: '1 hour' }
const wort = (x: unknown) => (typeof x === 'string' ? x : '')
const alsMail = (x: unknown) => { const m = wort(x).trim(); return m.length <= 254 && /^[^\s@<>"(),;:\\[\]]+@[^\s@<>"(),;:\\[\]]+\.[^\s@<>"(),;:\\[\].]{2,}$/.test(m) ? m : '' }
const seite = (req: Request) => new URL(req.url).origin

// Verschickt eine Mail. Ist noch kein Mailzugang eingetragen, zeigt die Seite sie ersatzweise an, aber nur, solange die ganze Seite verschlossen ist.
async function post(an: string, brief: Brief, context: Context) {
  if (versandBereit()) {
    try { await verschicke(an, brief); return {} } catch (e) { console.error('Mail nicht verschickt:', e); throw new Fehler(503, 'Die Mail ließ sich gerade nicht verschicken. Versuch es in zwei Minuten noch einmal.') }
  }
  if (await verschlossen(context)) return { vorschau: { an, betreff: brief.betreff, html: brief.html.replace('cid:kopf', '/bild/mail.jpg') } }
  console.error('Es ist kein Mailzugang eingetragen (MAIL_SERVER).')
  throw new Fehler(503, 'Gerade gehen keine Mails hinaus. Der Fehler liegt an der Seite, versuch es bitte später noch einmal.')
}
// Je Adresse höchstens alle zwei Minuten eine Mail und fünf am Tag. So lässt sich niemandem das Postfach füllen.
async function bremse(mail: string) {
  if (await zuViel(mail, 'mail', 2, 1)) return 'Die letzte Mail ist noch keine zwei Minuten alt. Schau auch im Spam-Ordner nach.'
  if (await zuViel(mail, 'mail', 1440, 5)) return 'Heute sind schon fünf Mails an diese Adresse gegangen. Morgen geht es weiter.'
  await zaehle(mail, 'mail')
  return ''
}
async function neuerLink(nutzer: string, art: keyof typeof GILT) {
  const s = zufall()
  await sql`insert into links (schluessel, nutzer, art) values (${pruefsumme(s)}, ${nutzer}, ${art})`
  return s
}
const einladung = async (nutzer: string, mail: string, req: Request, context: Context) => post(mail, willkommen(seite(req), `${seite(req)}/#bestaetigen=${await neuerLink(nutzer, 'bestaetigen')}`), context)

export async function registrieren(req: Request, context: Context) {
  const d = await lies(req), name = wort(d.name).normalize('NFKC').trim(), mail = alsMail(d.mail), pw = wort(d.pw).slice(0, 300)
  if (nameMangel(name)) throw new Fehler(400, nameMangel(name), { feld: 'name' })
  if (!mail) throw new Fehler(400, 'Bitte gib eine gültige Mail-Adresse ein.', { feld: 'mail' })
  if (wegwerf(mail)) throw new Fehler(400, 'Wegwerfadressen gehen hier nicht. Nimm eine Adresse, die du behältst.', { feld: 'mail' })
  if (pwMangel(pw, name, mail)) throw new Fehler(400, pwMangel(pw, name, mail), { feld: 'pw' })
  const vergeben = new Fehler(409, 'Dieser Benutzername ist schon vergeben.', { feld: 'name' }), grund = d.falle !== '' ? 'Honigtopf' : await pruefeKarte(d.karte)
  if (grund) { console.warn('Registrierung abgelehnt:', grund); throw new Fehler(400, 'Das Konto wurde nicht angelegt. Lade die Seite neu und versuch es noch einmal.') }
  const zu = await verschlossen(context)
  if (!(await nameFrei(name, zu))) throw vergeben
  const [da] = await sql`select 1 from nutzer where lower(mail) = lower(${mail}) and bestaetigt is not null`, summe = await verschluessle(pw), warte = await bremse(mail)
  if (warte) throw new Fehler(429, warte)
  // Ob es zu dieser Adresse schon ein Konto gibt, steht nur in der Mail, nie auf der Seite.
  if (da) return privat({ ok: true, ...(await post(mail, schonDa(seite(req)), context)) })
  // Ein nie bestätigtes Konto mit dieser Adresse oder diesem Namen macht das neue ungültig, zum Beispiel nach einem Tippfehler in der Adresse. Zwei Tage alte verfallen.
  await sql`delete from nutzer where bestaetigt is null and mail is not null and (lower(mail) = lower(${mail}) or lower(name) = lower(${name}) or erstellt < now() - ${GILT.bestaetigen}::interval)`
  // Konten aus der Zeit mit Netlify Identity haben noch keine Mail-Adresse. Solange die Seite verschlossen ist, übernimmt sie, wer denselben Namen angibt.
  const [alt] = zu ? await sql`update nutzer set mail = ${mail}, passwort = ${summe}, erstellt = now() where lower(name) = lower(${name}) and mail is null returning id` : []
  const [neu] = alt ? [alt] : await sql`insert into nutzer (id, name, mail, passwort) values (gen_random_uuid()::text, ${name}, ${mail}, ${summe}) on conflict do nothing returning id`
  if (!neu) throw vergeben
  return privat({ ok: true, ...(await einladung(neu.id, mail, req, context)) })
}

export async function nochmal(req: Request, context: Context) {
  const mail = alsMail((await lies(req)).mail)
  if (!mail) throw new Fehler(400, 'Bitte gib deine Mail-Adresse ein.', { feld: 'mail' })
  const [n] = await sql`select id from nutzer where lower(mail) = lower(${mail}) and bestaetigt is null`, warte = await bremse(mail)
  if (warte) throw new Fehler(429, warte)
  return nebenbei(n && (() => einladung(n.id, mail, req, context)), context)
}
// Verschickt eine Mail, ohne die Antwort warten zu lassen. Sonst verriete ihre Dauer, ob es zu der Adresse ein Konto gibt.
async function nebenbei(schicke: false | undefined | (() => Promise<object>), context: Context) {
  if (!schicke) return privat({ ok: true })
  if (!versandBereit()) return privat({ ok: true, ...(await schicke()) })
  context.waitUntil(schicke().catch((e) => console.error('Mail nicht verschickt:', e)))
  return privat({ ok: true })
}

// Löst einen Link ein. Er gilt einmal, danach ist er weg.
const einloesen = async (schluessel: unknown, art: keyof typeof GILT) => {
  const [l] = await sql`delete from links where schluessel = ${pruefsumme(wort(schluessel))} and art = ${art} and erstellt > now() - ${GILT[art]}::interval returning nutzer`
  if (!l) throw new Fehler(410, 'Dieser Link gilt nicht mehr. Hast du ihn schon benutzt, melde dich einfach an. Sonst fordere eine neue Mail an.')
  return l.nutzer as string
}

export async function bestaetigen(req: Request, context: Context) {
  const id = await einloesen((await lies(req)).schluessel, 'bestaetigen')
  await sql`update nutzer set bestaetigt = now() where id = ${id} and bestaetigt is null`
  await sql`delete from links where nutzer = ${id} and art = 'bestaetigen'`
  // Das erste Konto gehört dem Betreiber. Bis dahin ist die Seite verschlossen, also kommt niemand anderes an diese Stelle.
  if (await verschlossen(context)) await sql`update nutzer set betreiber = true where id = ${id} and not exists (select 1 from nutzer where betreiber)`
  return privat({ ok: true }, 200, { 'Set-Cookie': await meldeAn(id) })
}

export async function anmelden(req: Request) {
  const d = await lies(req), mail = alsMail(d.mail), pw = wort(d.pw).slice(0, 300)
  if (await zuViel(mail, 'falsch', 15, 10)) throw new Fehler(429, 'Das waren zu viele Versuche. Warte 15 Minuten oder setz dein Passwort zurück.')
  const [n] = await sql`select id, passwort, bestaetigt from nutzer where lower(mail) = lower(${mail})`
  if (!(await stimmt(pw, n?.passwort))) { await zaehle(mail, 'falsch'); throw new Fehler(401, 'Mail-Adresse oder Passwort stimmt nicht.') }
  if (!n.bestaetigt) throw new Fehler(403, 'Du hast deine Mail-Adresse noch nicht bestätigt. Klick auf den Link in der Mail, dann bist du angemeldet.', { offenMail: true })
  await vergiss(mail, 'falsch')
  return privat({ ok: true }, 200, { 'Set-Cookie': await meldeAn(n.id) })
}

export async function abmelden(req: Request) {
  await meldeAb(req)
  return privat({ ok: true }, 200, { 'Set-Cookie': geloescht })
}

export async function vergessen(req: Request, context: Context) {
  const mail = alsMail((await lies(req)).mail)
  if (!mail) throw new Fehler(400, 'Bitte gib deine Mail-Adresse ein.', { feld: 'mail' })
  const [n] = await sql`select id from nutzer where lower(mail) = lower(${mail})`, warte = await bremse(mail)
  if (warte) throw new Fehler(429, warte)
  return nebenbei(n && (async () => post(mail, neuesPasswort(seite(req), `${seite(req)}/#passwort=${await neuerLink(n.id, 'passwort')}`), context)), context)
}

// Neues Passwort: entweder über den Link aus der Mail oder angemeldet mit dem alten
export async function passwort(req: Request, context: Context) {
  const d = await lies(req), pw = wort(d.pw).slice(0, 300), k = await konto(req)
  if (d.schluessel) {
    if (pwMangel(pw)) throw new Fehler(400, pwMangel(pw), { feld: 'pw' })
    const id = await einloesen(d.schluessel, 'passwort'), [n] = await sql`update nutzer set passwort = ${await verschluessle(pw)}, bestaetigt = coalesce(bestaetigt, now()) where id = ${id} returning mail`
    await sql`delete from sitzungen where nutzer = ${id}`; await sql`delete from links where nutzer = ${id}`; await vergiss(n.mail, 'falsch')
    melde(n.mail, req, context)
    return privat({ ok: true }, 200, { 'Set-Cookie': await meldeAn(id) })
  }
  if (!k) throw new Fehler(401, 'Bitte melde dich an.')
  if (pwMangel(pw, k.name, k.mail)) throw new Fehler(400, pwMangel(pw, k.name, k.mail), { feld: 'pw' })
  await pruefePasswort(k.id, k.mail, d.alt)
  await sql`update nutzer set passwort = ${await verschluessle(pw)} where id = ${k.id}`
  await meldeAndereAb(req, k.id); await sql`delete from links where nutzer = ${k.id}`
  melde(k.mail, req, context)
  return privat({ ok: true })
}
const melde = (mail: string, req: Request, context: Context) => { if (versandBereit()) context.waitUntil(verschicke(mail, passwortGeaendert(seite(req))).catch((e) => console.error('Mail nicht verschickt:', e))) }

// Fragt das Passwort noch einmal ab, auch wenn jemand angemeldet ist. Damit kann an einem offenen Gerät niemand Fremdes etwas Wichtiges ändern.
export async function pruefePasswort(id: string, mail: string, pw: unknown, feld = 'alt') {
  if (await zuViel(mail, 'falsch', 15, 10)) throw new Fehler(429, 'Das waren zu viele Versuche. Warte 15 Minuten.')
  const [n] = await sql`select passwort from nutzer where id = ${id}`
  if (!(await stimmt(wort(pw).slice(0, 300), n?.passwort))) { await zaehle(mail, 'falsch'); throw new Fehler(400, 'Das ist nicht dein jetziges Passwort.', { feld }) }
}
