// Regeln, die beim Bearbeiten der Seite leicht verloren gehen
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { it } from 'node:test';

const lies = (n) => readFileSync(new URL('../' + n, import.meta.url), 'utf8');
it('erlaubt genau das eine Skript, das im Kopf der Startseite steht', () => {
  const skripte = [...lies('public/index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]), csp = lies('netlify.toml').match(/Content-Security-Policy = "([^"]+)"/)[1];
  assert.equal(skripte.length, 1);
  assert.deepEqual([...csp.matchAll(/'sha256-([^']+)'/g)].map((m) => m[1]), skripte.map((s) => createHash('sha256').update(s).digest('base64')));
});
it('prüft neue Konten nur auf der öffentlichen Seite', () => { // hinter der Anmeldung bei Netlify würde diese Funktion jede Registrierung verhindern
  const wurzel = new URL('..', import.meta.url), da = () => existsSync(new URL('netlify/functions/identity.mts', wurzel));
  const baue = (mehr) => execFileSync(process.execPath, ['build.mjs'], { cwd: wurzel, env: { ...process.env, OEFFENTLICH: '', CONTEXT: '', ...mehr }, stdio: 'pipe' });
  const alles = { OEFFENTLICH: 'ja', URL: 'https://beispiel.test', IMPRESSUM_NAME: 'A', IMPRESSUM_STRASSE: 'B 1', IMPRESSUM_ORT: '1 C', IMPRESSUM_MAIL: 'a@beispiel.test' };
  baue({ ...alles, CONTEXT: 'production' }); assert.equal(da(), true);
  baue({ ...alles, CONTEXT: 'deploy-preview' }); assert.equal(da(), false);
  baue({}); assert.equal(da(), false);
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
