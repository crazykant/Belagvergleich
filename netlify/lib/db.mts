import type { Pool } from 'pg'
import { getDatabase } from '@netlify/database'

// Adresse und Zugang stellt Netlify über die Umgebung bereit, im Code steht nichts davon.
const db = getDatabase()
export const sql = db.sql
// Nur für Transaktionen. Der Treiber im Betrieb und der lokale haben dieselbe Schnittstelle.
export const pool = db.pool as unknown as Pool
