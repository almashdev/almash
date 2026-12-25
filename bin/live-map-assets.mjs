#!/usr/bin/env node
// Copies the Live map's files (MapLibre GL, PMTiles, the bundled outlines and the map's letters, with their licences) into the
// site's own public folder at build time: almash-live-map-assets public  ->  public/live-map/. The street tiles are not in it:
// the server serves them at /live-map/tiles/.
import { cpSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const to = process.argv[2];
if (!to || !existsSync(to) || !statSync(to).isDirectory()) { console.error('Usage: almash-live-map-assets <the site\'s public folder>'); process.exit(1); }
const from = fileURLToPath(new URL('../assets/live-map', import.meta.url)), out = join(resolve(to), 'live-map');
cpSync(from, out, { recursive: true, preserveTimestamps: true });
const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? size(join(d, f.name)) : statSync(join(d, f.name)).size), 0);
console.log(`Live map files copied to ${out} (${(size(from) / 1048576).toFixed(1)} MB, loaded only when a map opens)`);
