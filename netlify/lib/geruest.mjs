// Gerüst für alle Seiten außer dem Finder: Ratgeber und feste Seiten (build.mjs), das Register nach Marken (functions/seiten.mts).
// Suchmaschinen und KI-Suchen lesen sie, ohne JavaScript auszuführen.
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const LISTE = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss', '&': 'und' };
export const adresse = (s) => s.toLowerCase().replace(/[äöüß&]/g, (z) => LISTE[z]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Diese Links stehen am Fuß jeder Seite, auch in public/index.html und public/404.html.
export const FUSS = [['Über den Belagfinder', '/ueber'], ['Kontakt', '/kontakt'], ['Ratgeber', '/ratgeber'], ['Beläge nach Marken', '/belaege'], ['Impressum', '/impressum'], ['Datenschutz', '/datenschutz'], ['Barrierefreiheit', '/barrierefreiheit']];

/**
 * pfad: Adresse ohne Domain. pfade: [Name, Pfad] vom Anfang bis zur Seite darüber. url: Domain, leer solange sie nicht feststeht. test: Vorschau statt echter Seite. skript: Datei, die diese Seite zusätzlich braucht.
 * @param {{ titel: string, kurz: string, pfad: string, url?: string, pfade?: [string, string][], daten?: object[], test?: boolean, skript?: string, inhalt: string }} angaben
 */
export function seite({ titel, kurz, pfad, url = '', pfade = [], daten = [], test = false, skript = '', inhalt }) {
  const weg = [['Belagfinder', '/'], ...pfade];
  const ld = [...daten, ...(url ? [{ '@type': 'BreadcrumbList', itemListElement: [...weg, [titel, pfad]].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url + p })) }] : [])];
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>${esc(/Belagfinder/.test(titel) ? titel : titel + ' | Belagfinder')}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${esc(kurz)}">
<meta name="theme-color" content="#0c0e10">
${url ? `<link rel="canonical" href="${url}${pfad}">\n<meta property="og:url" content="${url}${pfad}">\n<meta property="og:image" content="${url}/bild/teilen.jpg">\n` : ''}<meta property="og:type" content="article">
<meta property="og:title" content="${esc(titel)}">
<meta property="og:description" content="${esc(kurz)}">
<meta property="og:locale" content="de_DE">
<meta property="og:site_name" content="Belagfinder">
<link rel="icon" href="/icon.png" type="image/png">
<link rel="apple-touch-icon" href="/icon-gross.png">
<link rel="preload" href="/fonts/breit.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/text.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/stil.css">
${ld.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': ld }).replace(/</g, '\\u003c')}</script>\n` : ''}</head>
<body>
<a class="sprung" href="#inhalt">Zum Inhalt</a>
<header class="kante" id="leiste">
 <a class="marke" href="/">Belagfinder${test ? ' <small>Test</small>' : ''}</a>
 <a class="ich" href="/#konto">Konto</a>
 <nav aria-label="Bereiche der Seite"><a href="/#fragen">Finder</a><a href="/#ergebnis">Ergebnis</a><a href="/#vergleich">Beläge</a><a href="/#bewerten">Bewerten</a><a href="/#erklaerung">Infos</a></nav>
</header>
<main class="blatt schrift" id="inhalt" tabindex="-1">
<p class="krume">${weg.map(([n, p]) => `<a href="${p}">${esc(n)}</a>`).join(' / ')}</p>
${inhalt}
</main>
<footer class="blatt"><p>Zulassung nach der Liste der ITTF, ohne Gewähr.</p><p>${FUSS.map(([n, p]) => `<a href="${p}"${p === pfad ? ' aria-current="page"' : ''}>${n}</a>`).join(' ')}</p></footer>${skript && `\n<script type="module" src="/${skript}"></script>`}
</body>
</html>
`;
}
