// Regeln, die beim Bearbeiten der Seite leicht verloren gehen
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { it } from 'node:test';
import { FUSS } from '../netlify/lib/geruest.mjs';
import { entschluessle, verschluessle } from '../public/link.js';
import { MEHRERE, alleFragen, felder } from '../public/motor.js';

const lies = (n) => readFileSync(new URL('../' + n, import.meta.url), 'utf8');
it('erlaubt genau das eine Skript, das im Kopf der Startseite steht', () => {
  const skripte = [...lies('public/index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]), csp = lies('netlify.toml').match(/Content-Security-Policy = "([^"]+)"/)[1];
  assert.equal(skripte.length, 1);
  assert.deepEqual([...csp.matchAll(/'sha256-([^']+)'/g)].map((m) => m[1]), skripte.map((s) => createHash('sha256').update(s).digest('base64')));
});
const WURZEL = new URL('..', import.meta.url), baue = (mehr) => execFileSync(process.execPath, ['build.mjs'], { cwd: WURZEL, env: { ...process.env, OEFFENTLICH: '', CONTEXT: '', URL: '', ...mehr }, stdio: 'pipe' }).toString();
it('geht erst mit allen Angaben und einem Mailzugang an die Öffentlichkeit', () => {
  const alles = { OEFFENTLICH: 'ja', CONTEXT: 'production', URL: 'https://beispiel.test', IMPRESSUM_NAME: 'Ada Muster', IMPRESSUM_STRASSE: 'Weg 1', IMPRESSUM_ORT: '12345 Ort', IMPRESSUM_MAIL: 'a@beispiel.test', MAIL_SERVER: 'mail.beispiel.test', MAIL_ABSENDER: 'hallo@beispiel.test', MAIL_ANBIETER: 'Post & Co., Weg 2' };
  for (const k of ['IMPRESSUM_STRASSE', 'MAIL_SERVER', 'MAIL_ANBIETER']) assert.throws(() => baue({ ...alles, [k]: '' }), new RegExp(`fehlt noch: ${k}`), k);
  baue(alles); assert.match(lies('dist/robots.txt'), /Sitemap/); assert.doesNotMatch(lies('dist/_headers'), /\/\*\n\s+X-Robots/);
  for (const n of ['impressum', 'datenschutz', 'ueber', 'kontakt', 'barrierefreiheit']) assert.doesNotMatch(lies(`dist/${n}.html`), /luecke|data-wer|undefined/, n);
  assert.match(lies('dist/impressum.html'), /Ada Muster/); assert.match(lies('dist/datenschutz.html'), /Post &#38; Co\., Weg 2/); assert.match(lies('dist/ueber.html'), /Ich heiße Ada Muster/); assert.match(lies('dist/index.html'), /"@type":"WebSite"/);
  baue({ ...alles, CONTEXT: 'deploy-preview' }); assert.match(lies('dist/robots.txt'), /Disallow: \/\n/); assert.match(lies('dist/kontakt.html'), /<small>Test<\/small>/);
  baue({}); assert.match(lies('dist/robots.txt'), /Disallow: \/\n/); assert.match(lies('dist/_headers'), /noindex/); assert.match(lies('dist/impressum.html'), /luecke/);
});
it('führt am Fuß jeder Seite zu denselben Seiten, und die gibt es auch', () => {
  const fuss = (n) => [...lies(n).match(/<footer[\s\S]*<\/footer>/)[0].matchAll(/<a href="([^"]+)"[^>]*>([^<]+)</g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(fuss('public/index.html'), FUSS); assert.deepEqual(fuss('dist/ueber.html'), FUSS);
  for (const [, p] of FUSS) if (p !== '/belaege') assert.ok(existsSync(new URL(`dist${p}.html`, WURZEL)), p); // /belaege kommt aus der Datenbank
});
it('steckt alle Antworten in den Link und holt sie unverändert wieder heraus', () => {
  const q = alleFragen(), voll = (f) => Object.fromEntries(q.flatMap((x) => felder(x).map((k) => [k, f(x)])));
  for (const a of [{ ttr: 0 }, { ttr: 2, stoert_v: [0, 5], belag_v: 1699, staerke_v: '2,0 mm', eigen: { 1699: { t: 10, s: 0, k: 7 } } }, { ohne: 1, beine: 3 }, { belag_r: 12, staerke_r: '2,1 mm bis max', ttr: 5 }, voll(([, , t, o]) => (MEHRERE[t] ? o.map((_, i) => i) : o.length - 1)), voll(([, , t]) => (MEHRERE[t] ? [0] : 0))]) {
    const code = verschluessle(a); assert.match(code, /^[\w.-]+$/); assert.ok(code.length < 80); assert.deepEqual(entschluessle(code), a);
  }
  const gut = verschluessle(voll(([, , t]) => (MEHRERE[t] ? [0] : 0)));
  for (const c of ['1', '0' + gut.slice(1), gut.slice(0, -1), gut + '0', '1' + 'z'.repeat(gut.length - 1), '<b>', '../..']) assert.equal(entschluessle(c), null, c);
  assert.deepEqual(entschluessle(gut + '.<x>.0.9.zzzzz')?.belag_v, undefined);
});
it('bewegt nur transform und opacity und hält sich an vier Dauern', () => { // 20 ms Versatz je Zeile, 1250 ms der Ball auf der 404-Seite: Ausnahmen in .ux-profile.md
  const alles = lies('public/stil.css'), auftritt = alles.match(/\/\* Auftritt der Startseite[\s\S]*?\/\* Ende des Auftritts/)[0], css = alles.replace(auftritt, '/*').replace(/\/\*[\s\S]*?\*\//g, ''); // der Auftritt darf länger dauern
  const dauern = [...css.matchAll(/(?:transition|animation)(?:-duration)?:([^;}]+)/g)].flatMap((m) => [...m[1].replace(/min\([^)]*\)[^)]*\)|calc\([^)]*\)/g, '').matchAll(/(?<![\w.])(\d*\.?\d+)(ms|s)\b/g)].map((d) => (d[2] === 's' ? 1000 : 1) * d[1]));
  assert.deepEqual([...new Set(dauern)].filter((d) => ![0, 20, 100, 150, 200, 300, 1250].includes(d)), []);
  assert.doesNotMatch(css, /transition(?:-property)?:[^;}]*\b(?:width|height|top|left|margin|padding|all)\b/);
  assert.doesNotMatch(auftritt.replace(/clip-path:inset/g, ''), /from\{[^}]*(?:width|height|top|left|margin|padding|clip-path)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\*,::before,::after,::backdrop\{transition:none!important;animation:none!important\}/);
});
it('lässt den Schläger an der Tischkante enden, damit der Griff am Handy nicht über dem Text liegt', () => {
  const q = lies('public/schlaeger.js'), bild = q.slice(q.indexOf('// 2 Bild')), an = bild.indexOf('gl.scissor('), aus = bild.indexOf('gl.disable(gl.SCISSOR_TEST)');
  assert.ok(an > 0 && an < bild.indexOf('flaeche(N.boden') && bild.indexOf('blatt(seite[x], x, {})') < aus && aus < bild.indexOf('of Z.flug)'));
  assert.match(lies('public/probe.js'), /ende: a\.bottom - c\.top/);
});
it('nennt Knöpfe für Vorlesegeräte so, wie sie zu sehen sind', () => {
  assert.match(lies('public/app.js'), /aria-label="\$\{g \? 'Gewählt' : 'Vergleichen'\}: \$\{esc\(r\.voll\)\}">\$\{g \? 'Gewählt' : 'Vergleichen'\}</);
});
