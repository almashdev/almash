#!/usr/bin/env node
// Copies pdf.js and its worker into public/vendor/pdfjs before each build (run it in the site's folder; pdfjs-dist is a
// dev dependency there). The pages that show a PDF load them from that address (sign-docs/pdf-view), so neither the public
// bundle nor the server carries them.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';

const from = dirname(createRequire(join(process.cwd(), 'package.json')).resolve('pdfjs-dist/package.json')), to = join(process.cwd(), 'public/vendor/pdfjs');
mkdirSync(to, { recursive: true });
for (const f of ['legacy/build/pdf.min.mjs', 'legacy/build/pdf.worker.min.mjs', 'LICENSE']) copyFileSync(join(from, f), join(to, basename(f)));
