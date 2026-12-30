// Baut die fertige Seite im Ordner dist: alles aus public, Programm und Stylesheet zusammengefasst, dazu den Ratgeber, Kopfangaben
// für Suchmaschinen und die Angaben im Impressum. Was nicht ins Repository gehört, kommt aus Umgebungsvariablen bei Netlify:
//   IMPRESSUM_NAME, IMPRESSUM_STRASSE, IMPRESSUM_ORT, IMPRESSUM_MAIL, IMPRESSUM_TELEFON   Angaben zum Betreiber, nie im Repository
//   OEFFENTLICH=ja   Suchmaschinen dürfen die Seite aufnehmen. Ohne vollständiges Impressum bricht der Build dann ab.
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { build, transform } from 'esbuild';
import { esc, seite } from './netlify/lib/geruest.mjs';
import { ERKLAERUNG, FRAGEN, GEWICHT, GLATT, NAMEN, START, alleFragen, wirkung } from './public/motor.js';

const U = process.env, P = new URL('dist/', import.meta.url), lies = (n) => readFileSync(new URL(n, P), 'utf8'), schreib = (n, t) => writeFileSync(new URL(n, P), t);
rmSync(P, { recursive: true, force: true }); cpSync(new URL('public/', import.meta.url), P, { recursive: true });

// ---------- Programm und Stylesheet zusammenfassen und verkleinern. Was erst später gebraucht wird (Schläger in 3D, Konto, Ball), bleibt ein
// eigener Teil und lädt erst dann. Die Namen der Teile enthalten eine Prüfsumme, deshalb darf der Browser sie dauerhaft behalten.
const identitaet = { name: 'identitaet', setup: (b) => b.onResolve({ filter: /^\.\/identity\.js$/ }, () => b.resolve('@netlify/identity', { kind: 'import-statement', resolveDir: import.meta.dirname })) };
for (const n of readdirSync(P)) if (n.endsWith('.js')) rmSync(new URL(n, P));
const { metafile } = await build({ entryPoints: ['public/app.js'], bundle: true, splitting: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true, legalComments: 'none', outdir: 'dist', entryNames: '[name]', chunkNames: 'teile/[name]-[hash]', plugins: [identitaet], metafile: true });
const stil = (await transform(lies('stil.css'), { loader: 'css', minify: true, legalComments: 'none' })).code.trim(); schreib('stil.css', stil);
const vorab = metafile.outputs['dist/app.js'].imports.filter((x) => x.kind === 'import-statement').map((x) => `<link rel="modulepreload" href="${x.path.replace('dist/', '')}">`).join('\n');

const offen = U.OEFFENTLICH === 'ja' && U.CONTEXT === 'production', url = (U.URL ?? '').replace(/^http:/, 'https:').replace(/\/$/, '');
// Die Prüfung neuer Konten gibt es nur auf der öffentlichen Seite, warum steht in netlify/ereignisse/identity.mts.
const pruefung = new URL('netlify/functions/identity.mts', import.meta.url);
if (offen) cpSync(new URL('netlify/ereignisse/identity.mts', import.meta.url), pruefung); else rmSync(pruefung, { force: true });
const PFLICHT = ['IMPRESSUM_NAME', 'IMPRESSUM_STRASSE', 'IMPRESSUM_ORT', 'IMPRESSUM_MAIL'], fehlt = PFLICHT.filter((k) => !U[k]?.trim());
if (offen && fehlt.length) throw new Error(`OEFFENTLICH steht auf ja, aber im Impressum fehlt noch: ${fehlt.join(', ')}`);

// ---------- Impressum und Datenschutz
for (const n of ['impressum.html', 'datenschutz.html']) {
  // Die Telefonnummer ist freiwillig. Sind alle Pflichtangaben da und sie fehlt, verschwindet die Zeile.
  const text = fehlt.length || U.IMPRESSUM_TELEFON?.trim() ? lies(n) : lies(n).replace(/<br>Telefon: <span[^>]*>[^<]*<\/span>/, '');
  schreib(n, text.replace(/<span class="luecke" data-feld="(\w+)">[^<]*<\/span>/g, (ganz, k) => { const w = U[k]?.trim(); return !w ? ganz : k === 'IMPRESSUM_MAIL' ? `<a href="mailto:${esc(w)}">${esc(w)}</a>` : esc(w); }));
}

// ---------- Suchmaschinen
const ld = (l) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': l }).replace(/</g, '\\u003c')}</script>`;
const start = lies('index.html'), kurz = start.match(/name="description" content="([^"]+)"/)[1];
const kopf = `${url ? `<link rel="canonical" href="${url}/">\n<meta property="og:url" content="${url}/">\n<meta property="og:image" content="${url}/bild/teilen.jpg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="Tischtennisschläger auf einem Tisch, daneben die Frage: Welcher Belag passt zu dir?">\n<meta name="twitter:card" content="summary_large_image">\n` : ''}<meta property="og:type" content="website">
<meta property="og:title" content="Welcher Tischtennisbelag passt zu dir?">
<meta property="og:description" content="${kurz}">
<meta property="og:locale" content="de_DE">
${ld([{ '@type': 'WebApplication', name: 'Belagfinder', ...(url && { url: url + '/' }), applicationCategory: 'SportsApplication', operatingSystem: 'Web', inLanguage: 'de', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, description: kurz }])}`;
// Die Startseite trägt ihr Stylesheet gleich mit sich. Das spart einen Weg zum Server, bevor etwas zu sehen ist. Die übrigen Seiten laden stil.css.
schreib('index.html', start.replace(/<!--kopf-->[\s\S]*?<!--\/kopf-->/, () => `${vorab}\n${kopf}`).replace('<link rel="stylesheet" href="stil.css">', () => `<style>${stil}</style>`));
schreib('robots.txt', offen ? `User-agent: *\nDisallow: /api/\n\nSitemap: ${url}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
schreib('_headers', offen ? '# Die Seite ist öffentlich, Suchmaschinen dürfen sie aufnehmen.\n/404.html\n  X-Robots-Tag: noindex\n' : '# Solange OEFFENTLICH nicht auf ja steht, soll keine Suchmaschine die Seite aufnehmen.\n/*\n  X-Robots-Tag: noindex\n');

// ---------- Ratgeber: dieselben Texte und Zahlen, mit denen der Finder rechnet
const H = [
  ['Welcher Belag verzeiht am meisten Fehler?', 'Einer mit viel Kontrolle, weichem Schwamm, wenig klebriger Oberfläche und ruhigem Tempo. Der Belagfinder rechnet das aus: 45 % Kontrolle, 25 % weicher Schwamm, 15 % wenig klebrig, 15 % wenig Tempo.'],
  ['Weicher oder harter Schwamm?', 'Das hängt vor allem am Armzug. Bei kurzem, eher langsamem Armzug passt ein weicher Schwamm, weil der Topspin damit auch ohne viel Kraft klappt. Bei langem, schnellem Armzug passt ein härterer, weil ein weicher Belag bei harten Schlägen durchschlägt.'],
  ['Mein Ball geht oft ins Netz. Welcher Belag hilft?', 'Einer mit höherem Ballbogen. Der Ball fliegt dann beim Topspin steiler vom Schläger ab, das hilft vor allem gegen Unterschnitt.'],
  ['Mein Ball geht oft zu lang. Welcher Belag hilft?', 'Ein ruhigerer Belag mit mehr Kontrolle. Weniger Tempo verkürzt die Flugbahn, ohne dass du deine Technik ändern musst.'],
  ['Der Ball springt mir beim Block weg. Woran liegt das?', 'Meist ist der Belag zu schnell oder zu klebrig. Beides macht den Block schwerer, weil Tempo und Schnitt des Gegners stärker durchkommen.'],
  ['Was hilft gegen starken Schnitt des Gegners?', 'Eine griffige statt klebrige Oberfläche. Je klebriger ein Belag ist, desto stärker nimmt er auch fremden Schnitt an.'],
  ['Welche Schwammstärke soll ich nehmen?', 'Dicker Schwamm ist schneller, dünner verzeiht mehr. Wer viel Sicherheit braucht, fängt mit 1,8 mm an, die meisten kommen mit 2,0 mm gut zurecht, ab 2,1 mm lohnt es sich nur mit schnellem Armzug.'],
  ['Welche Beläge sind im Punktspiel erlaubt?', 'Nur Beläge, die auf der aktuellen Zulassungsliste der ITTF stehen. Der Belagfinder schlägt nur solche Beläge vor.'],
];
for (const x of H) x[1] = x[1].replace(/ %/g, '\u00a0%').replace(/(\d) mm/g, '$1\u00a0mm');
const f2 = (x) => x.toFixed(2).replace('.', ',');
let nr = 0;
const inhalt = `<h1>Welcher Tischtennisbelag passt zu mir?</h1>
<p>Der richtige Belag gleicht aus, was dir im Spiel fehlt, und lässt in Ruhe, was schon klappt. Entscheidend sind dein Armzug, deine häufigsten Fehler, deine Beinarbeit und das, was dich am jetzigen Belag stört. Der <a href="/#fragen">Belagfinder</a> fragt ${alleFragen().length} Dinge ab und rechnet daraus einen Wunsch für ${GLATT.length} Eigenschaften aus. Hier steht, was jede Eigenschaft bedeutet und was jede Antwort bewirkt.</p>
<h2>Häufige Fragen</h2>
${H.map(([f, a]) => `<h3>${f}</h3>\n<p>${a}</p>`).join('\n')}
<h2>Die ${GLATT.length} Eigenschaften eines Belags</h2>
<p>Alle Eigenschaften laufen von 0 bis 10. Moderne Beläge liegen bei Tempo, Spin und Kontrolle meist zwischen 8 und 9,5.</p>
${GLATT.map((k) => { const e = ERKLAERUNG[k]; return `<h3>${NAMEN[k]}</h3>\n<p>${e.was} <b>Hoch:</b> ${e.hoch} <b>Niedrig:</b> ${e.tief}</p>`; }).join('\n')}
<h2>So rechnet der Belagfinder</h2>
<p>Jede Antwort schiebt den Wunsch bei einer oder mehreren Eigenschaften nach oben oder unten. Je mehr Antworten eine Eigenschaft betreffen, desto wichtiger wird sie. Danach vergleicht der Finder jeden Belag mit dem Wunsch und vergibt bis zu 100 Punkte:</p>
<p class="formel">Punkte = 100 · (1 − √(Summe G · q² ÷ Summe G))</p>
<p>G ist die Wichtigkeit einer Eigenschaft, q der Abstand zwischen Belag und Wunsch auf einer Skala von 0 bis 1. Ohne Antworten gelten diese Startwerte:</p>
<div class="weit"><table><thead><tr><th>Eigenschaft</th><th>Start</th><th>Grundgewicht</th></tr></thead><tbody>${GLATT.map((k) => `<tr><td>${NAMEN[k]}</td><td>${f2(START[k])}</td><td>${f2(GEWICHT[k])}</td></tr>`).join('')}</tbody></table></div>
<h2>Alle ${alleFragen().length} Fragen und ihre Wirkung</h2>
<p>Plus schiebt den Wunsch nach oben, minus nach unten. 0,05 ist wenig, 0,30 ist viel.</p>
${FRAGEN.map(([, titel, qs]) => `<h3>${titel}</h3>\n${qs.map(([id, f, , opt]) => `<h4>${++nr}. ${f}</h4>\n<ul class="wirk">${opt.map((o, i) => `<li><span>${o[0]}</span><small>${wirkung(id, i, o)}</small></li>`).join('')}</ul>`).join('\n')}`).join('\n')}
<p><a class="btn" href="/#fragen">Fragebogen starten</a></p>`;
schreib('ratgeber.html', seite({ titel: 'Welcher Tischtennisbelag passt zu mir?', kurz: 'Was Tempo, Spin, Kontrolle, Härte und Ballbogen bedeuten, welcher Belag bei welchem Fehler hilft und wie der Belagfinder daraus rechnet.', pfad: '/ratgeber', url, daten: [{ '@type': 'FAQPage', inLanguage: 'de', mainEntity: H.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) }], inhalt }));

// ---------- Testumgebung: Jede Vorschau trägt „Test“ im Kopf, damit sie niemand mit der echten Seite verwechselt.
if (['deploy-preview', 'branch-deploy'].includes(U.CONTEXT)) for (const n of ['index.html', 'impressum.html', 'datenschutz.html', 'ratgeber.html', '404.html']) schreib(n, lies(n).replace(/(<a class="marke"[^>]*>Belagfinder)</, '$1 <small>Test</small><'));
console.log(offen ? `Öffentlich unter ${url}` : 'Nicht öffentlich: Suchmaschinen bleiben draußen.', fehlt.length ? `Im Impressum fehlt noch: ${fehlt.join(', ')}` : 'Impressum vollständig.');
