// Ersatz für die Umgebung, die Netlify einer Funktion bereitstellt: Einstellungen, Kontext, Zwischenspeicher, Anmeldedienst, Datenbank.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import pg from 'pg';
import { NetlifyDB } from '@netlify/database-dev';

const WURZEL = new URL('..', import.meta.url).pathname;
const lauf = new AsyncLocalStorage();
globalThis.Netlify = { env: { get: (k) => process.env[k], has: (k) => k in process.env, set: (k, v) => (process.env[k] = v), delete: (k) => delete process.env[k], toObject: () => ({ ...process.env }) }, get context() { return lauf.getStore()?.context ?? null; } };
Object.defineProperty(globalThis, 'netlifyIdentityContext', { get: () => lauf.getStore()?.identityContext ?? null });

const b64 = (x) => Buffer.from(x).toString('base64url');
const schluessel = (id, daten, sek = 3600) => {
  const kopf = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' })) + '.' + b64(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + sek, ...daten }));
  return kopf + '.' + createHmac('sha256', 'test').update(kopf).digest('base64url');
};
const pruefe = (jwt) => {
  const t = String(jwt ?? '').split('.');
  if (t.length !== 3 || createHmac('sha256', 'test').update(t[0] + '.' + t[1]).digest('base64url') !== t[2]) return null;
  const d = JSON.parse(Buffer.from(t[1], 'base64url'));
  return d.exp > Date.now() / 1000 ? d : null;
};

// Anmeldedienst nach dem Vorbild von GoTrue, das hinter Netlify Identity steckt
export class Anmeldedienst {
  pruefer = null; nutzer = new Map(); mails = []; auffrischen = new Map(); an = true; autoconfirm = false;
  zeig = (u) => ({ id: u.id, aud: '', role: '', email: u.email, confirmed_at: u.confirmed_at, confirmation_sent_at: u.confirmation_sent_at, app_metadata: { provider: 'email' }, user_metadata: u.daten, created_at: u.created_at, updated_at: u.created_at });
  finde = (mail) => [...this.nutzer.values()].find((u) => u.email === String(mail).toLowerCase());
  ausweis(u) { const r = randomUUID(); this.auffrischen.set(r, u.id); return { access_token: schluessel(u.id, { email: u.email, app_metadata: { provider: 'email' }, user_metadata: u.daten }), token_type: 'bearer', expires_in: 3600, refresh_token: r }; }
  mail(u, art) { const token = randomUUID(); u[art] = token; this.mails.push({ an: u.email, art, token }); }
  async antwort(req, pfad) {
    const J = (d, status = 200) => Response.json(d, { status }), M = (msg, code) => J({ code, msg }, code), G = (t) => J({ error: 'invalid_grant', error_description: t }, 400);
    if (!this.an) return new Response('Not Found', { status: 404 });
    const text = await req.text(), form = new URLSearchParams(text), json = (() => { try { return JSON.parse(text); } catch { return {}; } })();
    const ich = () => { const d = pruefe(req.headers.get('authorization')?.slice(7)); return d && this.nutzer.get(d.sub); };
    switch (`${req.method} ${pfad.split('/').slice(0, 3).join('/')}`) {
      case 'GET /settings': return J({ external: { email: true }, disable_signup: false, autoconfirm: this.autoconfirm });
      case 'POST /signup': {
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(json.email ?? '')) return M('Unable to validate email address: invalid format', 422);
        if (!json.password) return M('Signup requires a valid password', 422);
        let u = this.finde(json.email);
        if (u?.confirmed_at) return M('A user with this email address has already been registered', 400);
        if (u) Object.assign(u.daten, json.data);
        else {
          u = { id: randomUUID(), email: json.email.toLowerCase(), password: json.password, daten: { ...json.data }, created_at: new Date().toISOString() };
          if (this.pruefer) { const e = await this.pruefer({ id: u.id, email: u.email, userMetadata: u.daten }); if (e === false) return M('Signup denied', 401); if (e?.user) u.daten = e.user.userMetadata; }
          this.nutzer.set(u.id, u);
        }
        u.confirmation_sent_at = new Date().toISOString();
        this.mail(u, 'confirmation');
        return J(this.zeig(u));
      }
      case 'POST /token': {
        if (form.get('grant_type') === 'refresh_token') { const u = this.nutzer.get(this.auffrischen.get(form.get('refresh_token'))); this.auffrischen.delete(form.get('refresh_token')); return u ? J(this.ausweis(u)) : G('Invalid Refresh Token'); }
        const u = this.finde(form.get('username'));
        if (!u || u.password !== form.get('password')) return G('No user found with that email, or password invalid.');
        return u.confirmed_at ? J(this.ausweis(u)) : G('Email not confirmed');
      }
      case 'POST /verify': {
        const art = json.type === 'signup' ? 'confirmation' : 'recovery', u = [...this.nutzer.values()].find((x) => x[art] && x[art] === json.token);
        if (!u) return M(art === 'recovery' ? 'Recovery Token not found' : 'Confirmation Token not found', 404);
        delete u[art]; u.confirmed_at ??= new Date().toISOString();
        return J(this.ausweis(u));
      }
      case 'POST /recover': { const u = this.finde(json.email); if (!u) return M('User not found', 404); if (u.recovery) return M('Rate limit exceeded, try again later', 429); this.mail(u, 'recovery'); return J({}); }
      case 'GET /user': { const u = ich(); return u ? J(this.zeig(u)) : M('Invalid token', 401); }
      case 'PUT /user': { const u = ich(); if (!u) return M('Invalid token', 401); if (json.password) u.password = json.password; if (json.data) Object.assign(u.daten, json.data); return J(this.zeig(u)); }
      case 'POST /logout': return new Response(null, { status: 204 });
      case 'DELETE /admin/users': { if (req.headers.get('authorization') !== 'Bearer betreiber') return M('Forbidden', 403); this.nutzer.delete(pfad.split('/')[3]); return J({}); }
    }
    return M('Not Found', 404);
  }
}

// Baut eine Funktion wie Netlify zu einer Datei und lädt sie.
async function lade(name) {
  const ziel = `${WURZEL}.netlify/test/${name.replace(/\W+/g, '_')}-${process.pid}.mjs`; // eigener Name je Prozess, falls zwei Testserver zugleich bauen
  mkdirSync(`${WURZEL}.netlify/test`, { recursive: true });
  await build({ entryPoints: [`${WURZEL}netlify/${name === 'identity' ? 'ereignisse' : 'functions'}/${name}.mts`], bundle: true, packages: 'external', platform: 'node', format: 'esm', outfile: ziel, logLevel: 'error' });
  return import(pathToFileURL(ziel) + '?' + Date.now());
}

// treiber "server" spricht direkt mit der Testdatenbank, "serverless" geht wie im Betrieb über HTTP.
// kontext "betreiber" gibt der Funktion wie im Betrieb den Betreiberschlüssel, "cookie" nur das Cookie des Nutzers.
// besitzer: true ahmt nach, dass jemand über die Anmeldung bei Netlify auf die nicht öffentliche Seite gekommen ist.
export async function umgebung({ treiber = 'server', kontext = 'betreiber', ordner, besitzer = false, pruefen = false } = {}) {
  const db = new NetlifyDB({ logger: () => {}, ...(ordner && { directory: ordner }) }), url = await db.start();
  await db.applyMigrations(`${WURZEL}netlify/database/migrations`);
  Object.assign(process.env, { NETLIFY_PURGE_API_TOKEN: 'test', SITE_ID: 'test', NETLIFY_DB_URL: treiber === 'serverless' ? 'postgresql://nutzer:geheim@db.beispiel.test/belagfinder' : url });
  if (treiber === 'serverless') process.env.NETLIFY_DB_DRIVER = 'serverless'; else delete process.env.NETLIFY_DB_DRIVER;
  const dienst = new Anmeldedienst(), geleert = [], speicher = new Map(), aufrufe = {}, holen = globalThis.fetch, basis = { wert: 'http://localhost' }, extern = new Map();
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
    if (u.startsWith(basis.wert + '/.netlify/identity')) return dienst.antwort(new Request(u, opt), new URL(u).pathname.slice(18));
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
    const kekse = Object.fromEntries((req.headers.get('cookie') ?? '').split(/;\s*/).filter(Boolean).map((c) => [c.slice(0, c.indexOf('=')), decodeURIComponent(c.slice(c.indexOf('=') + 1))]));
    const offen = [], origin = new URL(req.url).origin, claims = pruefe(kekse.nf_jwt);
    const context = { cookies: { get: (n) => kekse[n], set() {}, delete() {} }, site: { url: origin }, url: new URL(req.url), waitUntil: (p) => offen.push(p), ...(zustand.besitzer && { user: { id: 'besitzer', email: 'besitzer@beispiel.de' } }) };
    const identityContext = kontext === 'betreiber' ? { url: origin + '/.netlify/identity', token: 'betreiber', ...(claims && { user: claims }) } : { url: origin + '/.netlify/identity' };
    const antwort = await lauf.run({ context, identityContext }, () => funktionen[name].default(req, context));
    await Promise.all(offen);
    const cdn = antwort.headers.get('Netlify-CDN-Cache-Control');
    if (cdn && antwort.ok) speicher.set(k, { marke: antwort.headers.get('Netlify-Cache-Tag'), antwort: antwort.clone() });
    return antwort;
  };
  const ereignis = async (name, art, daten) => { await hole(name); return lauf.run({ context: null }, () => funktionen[name].default[art](daten)); };
  // Wie bei Netlify auf der öffentlichen Seite: vor jedem neuen Konto läuft userValidate, deny() lehnt es ab. Auf der verschlossenen Seite fehlt dieser Schritt.
  if (pruefen) dienst.pruefer = async (user) => { let nein = false; const e = await ereignis('identity', 'userValidate', { user, deny: () => { nein = true; } }); return nein ? false : e; };
  return { zustand, db, dienst, geleert, aufrufe, speicher, rufe, ereignis, lade, basis, extern, ende: () => { globalThis.fetch = holen; } };
}
