// Packt eine Datei mit Startwerten für die Umgebungsvariable STARTWERTE: node startwerte.mjs datei.json
// Die Datei gehört nicht ins Repository. Aufbau je Belag: { marke, name, nr, n, zugelassen, werte: { t, s, k, h, o, g, b, w, d } }
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';

export const packe = (liste) => deflateRawSync(JSON.stringify(liste.map((b) => [b.marke, b.name, b.nr ?? '', b.n, b.zugelassen === false ? 0 : 1, ['t', 's', 'k', 'h', 'o', 'g', 'b', 'w', 'd'].map((k) => (b.werte[k] == null ? null : Math.round(b.werte[k] * 10)))])), { level: 9 }).toString('base64');
if (process.argv[2] && import.meta.url.endsWith(process.argv[1].split('/').pop())) console.log(packe(JSON.parse(readFileSync(process.argv[2], 'utf8'))));
