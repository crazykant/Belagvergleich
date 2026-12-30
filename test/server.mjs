// Lokaler Testserver: node test/server.mjs [Port] [beispiel] [fertig] [oeffentlich] [startwerte=datei.json]
// Änderungen in public sind nach dem Neuladen zu sehen. Mit "fertig" zeigt er stattdessen den Ordner dist, so wie Netlify ihn ausliefert.
// Mit "oeffentlich" prüft er neue Konten wie auf der öffentlichen Seite, sonst wie auf der verschlossenen gar nicht.
// Mit "beispiel" füllt er die Datenbank mit frei erfundenen Bewertungen, damit man Ergebnis und Vergleich sieht.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { build } from 'esbuild';
import { packe } from '../startwerte.mjs';
import { umgebung } from './ersatz.mjs';

const port = +(process.argv[2] ?? 8787), beispiel = process.argv.includes('beispiel');
const datei = process.argv.find((x) => x.startsWith('startwerte='))?.slice(11);
if (datei) process.env.STARTWERTE = packe(JSON.parse(await readFile(datei, 'utf8')));
const ordner = process.argv.includes('fertig') ? ['dist', 'public'] : ['public', 'dist'];
const wurzel = new URL('..', import.meta.url).pathname, u = await umgebung({ besitzer: !!datei, pruefen: process.argv.includes('oeffentlich') });
u.basis.wert = `http://localhost:${port}`;
if (beispiel) {
  await u.db.exec(`select setseed(0.42);
    insert into nutzer (id, name) select 'b' || i, 'Beispiel' || i from generate_series(1, 40) i;
    create temp table wahre as select id, art, row_number() over (order by random()) as z, 5 + 4.5 * random() as t, 5 + 4.5 * random() as s, 2 + 6 * random() as h, case when random() < .3 then 5 + 4 * random() else 2.5 * random() end as o from belaege where marke in ('Donic', 'Butterfly', 'Tibhar', 'Andro', 'Xiom', 'Victas', 'Nittaku', 'DHS', 'Sauer & Tröger', 'Dr. Neubauer', 'SpinLord') and random() < .3;
    update wahre set z = 3 where id = (select id from belaege where name = 'BlueGrip S2'); insert into wahre select id, art, 3, 7.5, 8.6, 6, 5 from belaege where name = 'BlueGrip S2' and id not in (select id from wahre);
    insert into bewertungen (nutzer, belag, tempo, spin, kontrolle, haerte, klebrig, abstufung, bogen, gewicht, haltbar, stoerung, umkehr)
    select 'b' || i, id, g(t), case when art = 'innen' then g(s) else g(3) end, g(13 - t * .7 - h * .1), g(h), case when art = 'innen' then g(o) end, case when art = 'innen' then g(6.5) end, case when art = 'innen' then g(5.5) end, g(3 + h * .4), g(6.5), case when art <> 'innen' then g(7) end, case when art <> 'innen' then g(6) end
    from wahre, generate_series(1, 40) i, lateral (select 1) x where i <= case when z % 7 = 0 then 3 else 6 + z % 30 end;`.replace(/\bg\(([^()]*(?:\([^()]*\))?[^()]*)\)/g, 'greatest(0, least(10, round(($1) + (random() + random() + random() - 1.5) * 1.8)))::int'));
}
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const csp = (await readFile(wurzel + 'netlify.toml', 'utf8')).match(/Content-Security-Policy = "([^"]+)"/)[1];
createServer(async (q, a) => {
  try {
    const url = new URL(q.url, u.basis.wert), koerper = ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(await q.toArray());
    const req = new Request(url, { method: q.method, headers: q.headers, body: koerper });
    let r;
    if (url.pathname === '/__mails') r = Response.json(u.dienst.mails);
    else if (url.pathname === '/__dienst') { u.dienst.an = url.searchParams.get('an') !== '0'; r = new Response('ok'); }
    else if (url.pathname.startsWith('/.netlify/identity')) r = await u.dienst.antwort(req, url.pathname.slice(18));
    else if (/^\/(belaege(\/|$)|sitemap\.xml$)/.test(url.pathname)) r = await u.rufe('seiten', req);
    else if (url.pathname.startsWith('/api/')) r = await u.rufe(url.pathname === '/api/karte' ? 'karte' : 'api', req);
    else if (url.pathname === '/identity.js') r = new Response((await build({ entryPoints: ['@netlify/identity'], absWorkingDir: wurzel, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', write: false })).outputFiles[0].contents, { headers: { 'Content-Type': TYP['.js'] } }); // im fertigen Bau steckt sie im Teil „konto“
    else {
      const p = normalize(url.pathname === '/' ? '/index.html' : url.pathname);
      const lies = (n, status = 200) => readFile(join(wurzel, ordner[0], n)).catch(() => readFile(join(wurzel, ordner[1], n))).then((d) => new Response(d, { status, headers: { 'Content-Type': TYP[extname(n)] ?? 'application/octet-stream', 'Content-Security-Policy': csp } }));
      r = await lies(p).catch(() => lies(p + '.html')).catch(() => lies('404.html', 404)); // wie Netlify: Adressen ohne Endung und die eigene Seite für alles, was es nicht gibt
    }
    a.writeHead(r.status, Object.fromEntries(r.headers)); a.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { console.error(e); a.writeHead(500); a.end(); }
}).listen(port, () => console.log(`Testserver läuft auf http://localhost:${port}${beispiel ? ' mit erfundenen Beispielwerten' : ''}`));
