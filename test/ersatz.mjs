// Ersatz für die Umgebung, die Netlify einer Funktion bereitstellt: Einstellungen, Kontext, Zwischenspeicher, Datenbank. Dazu ein Mailserver zum Testen.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import pg from 'pg';
import { NetlifyDB } from '@netlify/database-dev';

const WURZEL = new URL('..', import.meta.url).pathname;
const lauf = new AsyncLocalStorage();
globalThis.Netlify = { env: { get: (k) => process.env[k], has: (k) => k in process.env, set: (k, v) => (process.env[k] = v), delete: (k) => delete process.env[k], toObject: () => ({ ...process.env }) }, get context() { return lauf.getStore()?.context ?? null; } };

// Nimmt jede Mail an und merkt sich Empfänger, Betreff, Text und die Links darin.
export async function mailserver() {
  const mails = [], entziffere = (t) => Buffer.from(t.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString();
  const server = createServer((s) => {
    let rest = '', daten = null, an = ''; const sage = (x) => s.write(x + '\r\n'); sage('220 test'); s.on('error', () => {});
    s.on('data', (b) => { rest += b.toString('latin1'); for (let i; (i = rest.indexOf('\r\n')) >= 0;) {
      const z = rest.slice(0, i); rest = rest.slice(i + 2);
      if (daten) { if (z !== '.') { daten.push(z.replace(/^\.\./, '.')); continue; }
        const roh = daten.join('\n'), [, teil] = roh.match(/Content-Type: text\/plain[\s\S]*?\n\n([\s\S]*?)\n--/) ?? [], art = roh.match(/Content-Type: text\/plain[\s\S]*?Content-Transfer-Encoding: (\S+)/)?.[1], text = art === 'base64' ? Buffer.from(teil, 'base64').toString() : entziffere(teil ?? '');
        const betreff = (roh.match(/^Subject: (.*(?:\n .*)*)/m)?.[1] ?? '').replace(/\?=\n =\?/g, '?= =?').replace(/=\?UTF-8\?(B|Q)\?([^?]*)\?=\s*/gi, (_, a, x) => (a === 'B' ? Buffer.from(x, 'base64').toString() : entziffere(x.replaceAll('_', ' '))));
        mails.push({ an, betreff, text, von: roh.match(/^From: (.*)/m)?.[1], roh, link: text.match(/https?:\/\/\S+#(?:bestaetigen|passwort)=[\w-]+/)?.[0] ?? null }); daten = null; sage('250 ok'); continue; }
      if (/^DATA/i.test(z)) { daten = []; sage('354 los'); } else if (/^QUIT/i.test(z)) { sage('221 ok'); s.end(); } else { if (/^RCPT TO:<(.+?)>/i.test(z)) an = z.match(/<(.+?)>/)[1]; sage('250 ok'); }
    } });
  });
  await new Promise((f) => server.listen(0, '127.0.0.1', f)); server.unref();
  return { mails, port: server.address().port, ende: () => server.close() };
}

// Baut eine Funktion wie Netlify zu einer Datei und lädt sie.
async function lade(name) {
  const ziel = `${WURZEL}.netlify/test/${name.replace(/\W+/g, '_')}-${process.pid}.mjs`; // eigener Name je Prozess, falls zwei Testserver zugleich bauen
  mkdirSync(`${WURZEL}.netlify/test`, { recursive: true });
  await build({ entryPoints: [`${WURZEL}netlify/functions/${name}.mts`], bundle: true, packages: 'external', platform: 'node', format: 'esm', outfile: ziel, logLevel: 'error' });
  return import(pathToFileURL(ziel) + '?' + Date.now());
}

// treiber "server" spricht direkt mit der Testdatenbank, "serverless" geht wie im Betrieb über HTTP.
// besitzer: true ahmt nach, dass jemand über die Anmeldung bei Netlify auf die nicht öffentliche Seite gekommen ist.
// post: true trägt einen Mailzugang ein, der auf den Mailserver oben zeigt. Ohne ihn erscheinen Mails auf der verschlossenen Seite.
export async function umgebung({ treiber = 'server', ordner, besitzer = false, post = true } = {}) {
  const db = new NetlifyDB({ logger: () => {}, ...(ordner && { directory: ordner }) }), url = await db.start();
  await db.applyMigrations(`${WURZEL}netlify/database/migrations`);
  Object.assign(process.env, { NETLIFY_PURGE_API_TOKEN: 'test', SITE_ID: 'test', NETLIFY_DB_URL: treiber === 'serverless' ? 'postgresql://nutzer:geheim@db.beispiel.test/belagfinder' : url });
  if (treiber === 'serverless') process.env.NETLIFY_DB_DRIVER = 'serverless'; else delete process.env.NETLIFY_DB_DRIVER;
  const kasten = post ? await mailserver() : null; for (const [k, v] of Object.entries({ MAIL_SERVER: '127.0.0.1', MAIL_PORT: String(kasten?.port), MAIL_ABSENDER: 'hallo@belagfinder.test' })) if (post) process.env[k] = v; else delete process.env[k];
  process.env.ABLAGE_ORDNER = mkdtempSync(join(tmpdir(), 'ablage-'));
  const geleert = [], speicher = new Map(), aufrufe = {}, holen = globalThis.fetch, basis = { wert: 'http://localhost' }, extern = new Map();
  const direkt = new pg.Pool({ connectionString: url, max: 1 });
  globalThis.fetch = async (ziel, opt) => {
    const u = String(ziel?.url ?? ziel);
    if (extern.has(u)) return extern.get(u)();
    if (u === 'https://api.netlify.com/api/v1/purge') { const { cache_tags } = JSON.parse(opt.body); geleert.push(...cache_tags); for (const [k, v] of speicher) if (cache_tags.includes(v.marke)) speicher.delete(k); return new Response(null, { status: 202 }); }
    if (/^https:\/\/api\.beispiel\.test\/sql|^https:\/\/db\.beispiel\.test\/sql/.test(u)) {
      const { query, params } = JSON.parse(opt.body);
      try { const e = await direkt.query({ text: query, values: params, rowMode: 'array', types: { getTypeParser: () => (x) => x } }); return Response.json({ command: e.command, rowCount: e.rowCount, rows: e.rows, fields: e.fields }); }
      catch (e) { return Response.json({ message: e.message, code: e.code }, { status: 400 }); }
    }
    return holen(ziel, opt);
  };
  const funktionen = {}, laden = {}, zustand = { besitzer };
  const hole = async (name) => (funktionen[name] ??= await (laden[name] ??= lade(name))); // gleichzeitige Aufrufe bauen nur einmal
  // Ruft eine Funktion so auf, wie es der Verteiler von Netlify tut, samt Zwischenspeicher für öffentliche Antworten.
  const rufe = async (name, req) => {
    const k = new URL(req.url).pathname + new URL(req.url).search;
    if (req.method === 'GET' && speicher.has(k)) return speicher.get(k).antwort.clone();
    await hole(name);
    aufrufe[k] = (aufrufe[k] ?? 0) + 1;
    const offen = [], origin = new URL(req.url).origin;
    const context = { site: { url: origin }, url: new URL(req.url), waitUntil: (p) => offen.push(p), ...(zustand.besitzer && { user: { id: 'besitzer', email: 'besitzer@beispiel.de' } }) };
    const antwort = await lauf.run({ context }, () => funktionen[name].default(req, context));
    await Promise.all(offen);
    const cdn = antwort.headers.get('Netlify-CDN-Cache-Control');
    if (cdn && antwort.ok) speicher.set(k, { marke: antwort.headers.get('Netlify-Cache-Tag'), antwort: antwort.clone() });
    return antwort;
  };
  return { zustand, db, mails: kasten?.mails ?? [], geleert, aufrufe, speicher, rufe, lade, basis, extern, ende: () => { globalThis.fetch = holen; kasten?.ende(); } };
}

// Ein Browser für die Tests: behält das Cookie der Anmeldung und schickt es wieder mit.
export function browser(u, origin = 'http://localhost') {
  const b = { keks: '', async ruf(weg, { methode = 'GET', d, von = origin } = {}) {
    const a = await u.rufe(weg === 'karte' ? 'karte' : 'api', new Request(origin + '/api/' + weg, { method: methode, headers: { ...(b.keks && { cookie: b.keks }), ...(von && methode !== 'GET' && { origin: von }) }, body: d === undefined ? undefined : typeof d === 'string' ? d : JSON.stringify(d) }));
    const neu = a.headers.get('set-cookie'); if (neu) b.keks = /Max-Age=0/.test(neu) ? '' : neu.split(';')[0];
    return { s: a.status, h: a.headers, d: await a.json() };
  } };
  return b;
}

// Eine Eintrittskarte, als wäre sie schon eine Weile alt: unterschrieben mit dem Schlüssel aus der Datenbank, Aufgabe gelöst
export const loese = (karte, schwer) => { for (let n = 0; ; n++) if (Math.clz32(createHash('sha256').update(`${karte}.${n}`).digest().readUInt32BE(0)) >= schwer) return `${karte}.${n}`; };
export async function karte(u, sek = 10, schwer = 13) {
  const s = (await u.db.query('select wert from schluessel')).rows[0].wert, t = `${randomUUID()}.${Math.floor(Date.now() / 1000) - sek}.${schwer}`;
  return loese(`${t}.${createHmac('sha256', s).update(t).digest('hex')}`, schwer);
}
// Legt ein Konto an, wie es ein Mensch täte: Formular, Mail, Klick auf den Link. Gibt den angemeldeten Browser zurück.
export const PW = 'vier Wörter am Tisch';
export async function neuesKonto(u, mail, name, bestaetigt = true) {
  const b = browser(u), a = await b.ruf('konto/neu', { methode: 'POST', d: { name, mail, pw: PW, falle: '', karte: await karte(u) } });
  if (a.s !== 200) throw new Error(`${a.s} ${a.d.fehler}`);
  b.link = u.mails.findLast((m) => m.an === mail)?.link; b.schluessel = b.link?.split('=')[1];
  if (bestaetigt) await b.ruf('konto/bestaetigen', { methode: 'POST', d: { schluessel: b.schluessel } });
  return b;
}
