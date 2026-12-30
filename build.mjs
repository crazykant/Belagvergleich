// Packt die Netlify-Anmeldung für den Browser in eine eigene Datei, damit die Seite nichts von fremden Servern lädt.
import { build } from 'esbuild';
await build({ entryPoints: ['@netlify/identity'], bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true, legalComments: 'none', outfile: 'public/identity.js', logLevel: 'info' });
