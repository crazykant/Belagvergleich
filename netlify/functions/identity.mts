import type { UserDeletedEvent } from '@netlify/functions'
import { purgeCache } from '@netlify/cache'
import { sql } from '../lib/db.mts'

// Wird ein Konto im Netlify-Dashboard gelöscht, verschwinden auch Benutzername, Bewertungen und Rückmeldungen.
export default {
  async userDeleted(event: UserDeletedEvent) {
    await sql`delete from nutzer where id = ${event.user.id}`
    await purgeCache({ tags: ['werte'] }).catch((e) => console.error('Zwischenspeicher nicht geleert:', e))
    return undefined
  },
}
