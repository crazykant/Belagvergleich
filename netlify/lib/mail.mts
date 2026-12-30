// Mails der Seite: Texte, Aussehen und Versand. Verschickt wird über einen ganz normalen Mailzugang (SMTP), wie ihn jeder Anbieter zur Domain mitgibt.
// Die Zugangsdaten stehen in Umgebungsvariablen, nie im Code: MAIL_SERVER, MAIL_PORT, MAIL_NUTZER, MAIL_PASSWORT, MAIL_ABSENDER.
import { umwelt } from './anfrage.mts'
import { KOPF } from './mailkopf.mts'

export interface Brief { betreff: string; html: string; text: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const SCHRIFT = `font-family:'Libre Franklin','Helvetica Neue',Helvetica,Arial,sans-serif`
const absatz = (inhalt: string, mehr = '') => `<p style="margin:0 0 16px;${SCHRIFT};font-size:17px;line-height:1.55;color:#11181a;${mehr}">${inhalt}</p>`

interface Teile { betreff: string; vorschau: string; titel: string; absaetze: string[]; knopf: [string, string]; danach?: string[]; liste?: [string, [string, string][]]; gruss?: string; klein: string[]; seite: string }

// Mailprogramme können wenig, deshalb Tabellen und Angaben an jedem Element. Fett steht in den Texten zwischen zwei Sternchen.
function brief({ betreff, vorschau, titel, absaetze, knopf: [knopf, ziel], danach = [], liste, gruss, klein, seite }: Teile): Brief {
  const fett = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'), glatt = (t: string) => t.replaceAll('**', '')
  const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(betreff)}</title></head>
<body style="margin:0;padding:0;background:#edf1f1">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(vorschau)}${'&#8199;&#65279;&#847; '.repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#edf1f1"><tr><td align="center" style="padding:24px 10px 40px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff">
<tr><td style="font-size:0;line-height:0"><img src="cid:kopf" width="600" alt="Belagfinder" style="display:block;width:100%;max-width:600px;height:auto;border:0;background:#154f5e;color:#ffffff;${SCHRIFT};font-size:32px;font-weight:800;line-height:90px;text-align:center"></td></tr>
<tr><td style="padding:22px 8% 34px">
<h1 style="margin:0 0 18px;${SCHRIFT};font-size:36px;line-height:1.05;font-weight:800;letter-spacing:-1.2px;color:#11181a">${esc(titel)}</h1>
${absaetze.map((t) => absatz(fett(t))).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 24px"><tr><td bgcolor="#11181a" style="background:#11181a"><a href="${esc(ziel)}" style="display:inline-block;padding:18px 30px;${SCHRIFT};font-size:18px;line-height:1.2;font-weight:700;color:#ffffff;text-decoration:none">${esc(knopf)}</a></td></tr></table>
${danach.map((t) => absatz(fett(t))).join('\n')}
${liste ? `<h2 style="margin:34px 0 10px;${SCHRIFT};font-size:22px;line-height:1.2;font-weight:800;letter-spacing:-.5px;color:#11181a">${esc(liste[0])}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:3px solid #11181a">${liste[1].map(([a, b]) => `<tr><td style="padding:13px 0 14px;border-bottom:1px solid #d2d9da;${SCHRIFT};font-size:17px;line-height:1.45;color:#11181a"><b>${esc(a)}</b><br><span style="color:#546064">${esc(b)}</span></td></tr>`).join('')}</table>` : ''}
${gruss ? absatz(fett(gruss).replaceAll('\n', '<br>'), 'margin-top:28px') : ''}
</td></tr>
<tr><td style="padding:22px 8% 26px;background:#154f5e">${klein.map((t) => `<p style="margin:0 0 10px;${SCHRIFT};font-size:14px;line-height:1.5;color:#ffffff;word-break:break-word">${fett(t).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#ffffff">${u}</a>`)}</p>`).join('')}
<p style="margin:16px 0 0;${SCHRIFT};font-size:14px;line-height:1.5;color:#ffffff"><a href="${seite}/impressum" style="color:#ffffff">Impressum</a> &nbsp; <a href="${seite}/datenschutz" style="color:#ffffff">Datenschutz</a></p></td></tr>
</table></td></tr></table></body></html>`
  const text = [titel, ...absaetze.map(glatt), `${knopf}:\n${ziel}`, ...danach.map(glatt), ...(liste ? [`${liste[0]}\n${liste[1].map(([a, b]) => `- ${a} ${b}`).join('\n')}`] : []), ...(gruss ? [glatt(gruss)] : []), ...klein.map(glatt).filter((t) => !t.includes(ziel)), `Impressum: ${seite}/impressum\nDatenschutz: ${seite}/datenschutz`].join('\n\n')
  return { betreff, html, text }
}

export const willkommen = (seite: string, ziel: string) => brief({
  seite, betreff: 'Willkommen beim Belagfinder! Ein Klick fehlt noch', vorschau: 'Bestätige deine Mail-Adresse, dann ist dein Konto startklar.',
  titel: 'Schön, dass du dabei bist!',
  absaetze: ['Danke, dass du dich für ein Konto bei uns entschieden hast. Mit jeder Bewertung hilfst du anderen, den Belag zu finden, der wirklich zu ihrem Spiel passt.', 'Bestätige nur noch kurz deine Mail-Adresse, dann ist dein Konto startklar:'],
  knopf: ['Mail-Adresse bestätigen', ziel],
  liste: ['Damit kannst du gleich loslegen', [['Bewerte deinen jetzigen Belag.', 'Das dauert eine Minute und hilft allen, die gerade über ihn nachdenken.'], ['Finde heraus, was zu dir passt.', '21 Fragen zu deinem Spiel, danach siehst du je drei Vorschläge für Vorhand und Rückhand.'], ['Teste einen Vorschlag.', 'Sag uns nach ein paar Trainings, wie er passt. Aus deiner Rückmeldung lernt der Finder.']]],
  gruss: 'Viel Spaß an der Platte!\n**Dein Belagfinder**',
  klein: [`Der Knopf geht nicht? Kopier diesen Link in deinen Browser: ${ziel}`, 'Der Link gilt zwei Tage. Du hast gar kein Konto angelegt? Dann musst du nichts tun, wir löschen deine Adresse nach zwei Tagen von selbst.', 'Nach deinem Passwort fragen wir dich nie per Mail.'],
})

export const neuesPasswort = (seite: string, ziel: string) => brief({
  seite, betreff: 'Neues Passwort für den Belagfinder', vorschau: 'Über diesen Link legst du ein neues Passwort fest.',
  titel: 'Passwort vergessen? Kein Problem.',
  absaetze: ['Das passiert uns allen. Über den Knopf legst du ein neues fest und bist danach gleich angemeldet.'],
  knopf: ['Neues Passwort festlegen', ziel],
  gruss: 'Bis gleich an der Platte!\n**Dein Belagfinder**',
  klein: [`Der Knopf geht nicht? Kopier diesen Link in deinen Browser: ${ziel}`, 'Der Link gilt eine Stunde. Du hast das nicht angefordert? Dann lass die Mail einfach liegen, dein altes Passwort gilt weiter.'],
})

export const schonDa = (seite: string) => brief({
  seite, betreff: 'Du hast schon ein Konto beim Belagfinder', vorschau: 'Melde dich einfach an.',
  titel: 'Wir kennen uns schon!',
  absaetze: ['Gerade wollte jemand mit deiner Mail-Adresse ein Konto anlegen. Du hast aber schon eins. Melde dich einfach an. Weißt du dein Passwort nicht mehr, setzt du es dort zurück.'],
  knopf: ['Zur Anmeldung', `${seite}/#konto`],
  gruss: 'Viel Spaß an der Platte!\n**Dein Belagfinder**',
  klein: ['Das warst nicht du? Dann musst du nichts tun. An deinem Konto hat sich nichts geändert.'],
})

export const passwortGeaendert = (seite: string) => brief({
  seite, betreff: 'Dein Passwort beim Belagfinder ist geändert', vorschau: 'Das neue Passwort gilt ab sofort.',
  titel: 'Dein neues Passwort gilt',
  absaetze: ['Das Passwort zu deinem Konto wurde gerade geändert. Auf allen anderen Geräten bist du jetzt abgemeldet.', 'Warst du das nicht? Dann setz es bitte gleich zurück:'],
  knopf: ['Passwort zurücksetzen', `${seite}/#konto`],
  klein: ['Warst du es selbst, musst du nichts tun.'],
})

// Hinweis für den Betreiber, wenn jemand über „Kontakt“ geschrieben hat. Die Mail-Adresse des Absenders steht nur in der Übersicht.
export const neueNachricht = (seite: string, anlass: string, belag: string, text: string) => brief({
  seite, betreff: `Neue Nachricht: ${anlass}`, vorschau: text.slice(0, 90),
  titel: 'Jemand hat dir geschrieben', absaetze: [`**${anlass}**${belag ? `, zum Belag ${belag}` : ''}`, text.replaceAll('**', '')], knopf: ['Übersicht öffnen', `${seite}/#betrieb`],
  klein: ['Diese Mail bekommst du als Betreiber des Belagfinders, höchstens dreimal in der Stunde.'],
})

// ---------- Versand
export const versandBereit = () => !!umwelt('MAIL_SERVER')

export async function verschicke(an: string, { betreff, html, text }: Brief) {
  const { createTransport } = await import('nodemailer'), host = umwelt('MAIL_SERVER')!, port = Number(umwelt('MAIL_PORT') ?? 465), hier = host === '127.0.0.1'
  const versand = createTransport({
    host, port, secure: port === 465, requireTLS: port !== 465 && !hier, ignoreTLS: hier, connectionTimeout: 6000, greetingTimeout: 6000, socketTimeout: 9000,
    ...(umwelt('MAIL_NUTZER') && { auth: { user: umwelt('MAIL_NUTZER')!, pass: umwelt('MAIL_PASSWORT') ?? '' } }),
  })
  await versand.sendMail({
    from: { name: 'Belagfinder', address: umwelt('MAIL_ABSENDER') || umwelt('MAIL_NUTZER')! }, to: an, subject: betreff, text, html,
    attachments: [{ filename: 'belagfinder.jpg', content: Buffer.from(KOPF, 'base64'), cid: 'kopf', contentType: 'image/jpeg', contentDisposition: 'inline' }],
    headers: { 'Auto-Submitted': 'auto-generated' },
  })
}
