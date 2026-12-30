// Speicher für Sicherungen, getrennt von der Datenbank. Bei Netlify sind das „Blobs“, bei jedem anderen Anbieter ein Ordner: ABLAGE_ORDNER.
import { umwelt } from './anfrage.mts'

export interface Ablage { speichere(name: string, inhalt: Buffer): Promise<void>; lade(name: string): Promise<Buffer | null>; loesche(name: string): Promise<void> }

async function ordner(pfad: string): Promise<Ablage> {
  const { mkdir, readFile, rm, writeFile } = await import('node:fs/promises'), { join } = await import('node:path')
  await mkdir(pfad, { recursive: true })
  return { speichere: (n, i) => writeFile(join(pfad, n), i, { mode: 0o600 }), lade: (n) => readFile(join(pfad, n)).catch(() => null), loesche: (n) => rm(join(pfad, n), { force: true }) }
}
async function blobs(): Promise<Ablage> {
  const { getStore } = await import('@netlify/blobs')
  // Die Testumgebung hat ihren eigenen Speicher, damit sich ihre Sicherungen nie mit den echten mischen.
  const s = getStore({ name: Netlify.context?.deploy?.context && Netlify.context.deploy.context !== 'production' ? 'sicherung-test' : 'sicherung', consistency: 'strong' })
  return {
    speichere: async (n, i) => { await s.set(n, new Blob([new Uint8Array(i)])) },
    lade: async (n) => { const a = await s.get(n, { type: 'arrayBuffer' }); return a ? Buffer.from(a) : null },
    loesche: (n) => s.delete(n),
  }
}
export const ablage = () => { const o = umwelt('ABLAGE_ORDNER'); return o ? ordner(o) : blobs() }
