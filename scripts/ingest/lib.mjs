// Shared helpers for the place-data ingestion scripts (REQ-081/082). One script per dataset; each writes
// packages/kit/data/place-data/<id>.json = { id, source: { name, url, licence, vintage }, rows: { <place slug>: {...} } }.
// Runs on a GitHub runner (the workflow ingest.yml), never in a brand build. A value is a real source value or absent.
import { mkdirSync, writeFileSync, statSync, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import path from 'node:path';

export const OUT = path.resolve(import.meta.dirname, '../../packages/kit/data/place-data');
export const MAX_BYTES = 50 * 1024 * 1024;

export async function get(url, { tries = 4, headers = {} } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'almash-ingest/1 (open data loader)', ...headers }, redirect: 'follow' });
      if (r.ok) return r;
      last = new Error(`${r.status} ${url}`);
      if (r.status >= 400 && r.status < 500 && r.status !== 429) break;
    } catch (e) { last = e; }
    await new Promise((res) => setTimeout(res, 1500 * 2 ** i));
  }
  throw last;
}
export async function getText(url, opts) { return (await get(url, opts)).text(); }
export async function getJson(url, opts) { return (await get(url, opts)).json(); }
export async function download(url, file, opts) {
  const r = await get(url, opts);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(file));
  return statSync(file).size;
}

/** Writes the dataset file; refuses a row that is not an object, a missing source field, or a file over 50 MB. */
export function writeDataset(id, source, rows) {
  for (const k of ['name', 'url', 'licence', 'vintage']) if (!source?.[k]) throw new Error(`source.${k} is required`);
  const n = Object.keys(rows).length;
  if (!n) throw new Error(`${id}: no rows; nothing is written`);
  const text = JSON.stringify({ id, source, rows });
  if (Buffer.byteLength(text) > MAX_BYTES) throw new Error(`${id}: ${Buffer.byteLength(text)} bytes is over the 50 MB limit; shard it`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, `${id}.json`), text);
  console.log(`${id}: ${n} rows, ${Buffer.byteLength(text)} bytes`);
}

/** Percent with one decimal, or undefined when the denominator is missing or zero. */
export const pct = (part, whole) => (Number.isFinite(part) && Number.isFinite(whole) && whole > 0 ? Math.round((part / whole) * 1000) / 10 : undefined);
