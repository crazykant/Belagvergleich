import type { UserDeletedEvent, UserValidateEvent } from '@netlify/functions'
import { purgeCache } from '@netlify/cache'
import { sql } from '../lib/db.mts'
import { pruefeKarte } from '../lib/karte.mts'
import { nameMangel, wegwerf } from '../../public/regeln.js'

// Diese Datei wird erst mit OEFFENTLICH=ja zur Funktion, build.mjs kopiert sie dann nach netlify/functions. Solange die Seite hinter der Anmeldung bei
// Netlify liegt, käme der Anmeldedienst nämlich nicht an sie heran (401), und jede Registrierung würde scheitern. Bots kommen dort ohnehin nicht hin.
export default {
  // Läuft, bevor Netlify ein neues Konto anlegt und die Bestätigungsmail verschickt. Hier scheitern Bots, auch wenn sie das Formular umgehen.
  async userValidate(event: UserValidateEvent) {
    const { benutzername, karte, falle } = event.user.userMetadata ?? {}
    const grund = falle !== '' ? 'Honigtopf' : nameMangel(benutzername) ? 'Benutzername' : wegwerf(event.user.email ?? '') ? 'Wegwerfadresse' : await pruefeKarte(karte)
    if (grund) {
      console.warn('Registrierung abgelehnt:', grund, '| übergebene Felder:', Object.keys(event.user.userMetadata ?? {}).join(', ') || 'keine') // nur die Namen der Felder, nie ihr Inhalt
      return event.deny()
    }
    return { user: { ...event.user, userMetadata: { benutzername } } }
  },
  // Wird ein Konto im Netlify-Dashboard gelöscht, verschwinden auch Benutzername, Bewertungen und Rückmeldungen.
  async userDeleted(event: UserDeletedEvent) {
    await sql`delete from nutzer where id = ${event.user.id}`
    await purgeCache({ tags: ['werte'] }).catch((e) => console.error('Zwischenspeicher nicht geleert:', e))
    return undefined
  },
}
