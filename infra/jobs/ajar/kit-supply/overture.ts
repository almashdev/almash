import { zstdDecompressSync } from 'node:zlib';
import type { AsyncBuffer, FileMetaData } from 'hyparquet';

// Overture Maps places: free open data, a new release each month, read from its public bucket with no account. The files are
// sorted by position, so an area is read from each file's index and then only the parts that touch it (all of Canada: 590 of
// the parts, about a minute). Licences: CDLA Permissive 2.0, Apache 2.0 (Foursquare) and CC0; a site that shows the data
// carries OVERTURE_CREDIT. Runs in a server job, never in a web process (memory). Needs the package hyparquet.
const BUCKET = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/';
export const OVERTURE_CREDIT = 'Business facts from Overture Maps Foundation (overturemaps.org) and the business\'s own website.';
export interface Box { west: number; south: number; east: number; north: number }
export const CANADA_BOX: Box = { west: -141, south: 41.6, east: -52, north: 72 };
export const ONTARIO_BOX: Box = { west: -95.2, south: 41.6, east: -74.3, north: 56.9 };

export interface OverturePlace {
  id: string; confidence: number | null; operating_status?: string | null;
  names: { primary?: string | null } | null; taxonomy: { primary?: string | null; hierarchy?: string[] | null } | null;
  websites?: string[] | null; phones?: string[] | null; emails?: string[] | null;
  addresses?: Array<{ freeform?: string | null; locality?: string | null; region?: string | null; postcode?: string | null; country?: string | null }> | null;
  lat: number; lng: number;
}
const COLUMNS = ['id', 'confidence', 'operating_status', 'names', 'taxonomy', 'websites', 'phones', 'emails', 'addresses', 'bbox'];

async function get(url: string, headers: Record<string, string> = {}): Promise<Response> {
  for (let left = 3; ; left--) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) });
      if (r.ok) return r;
      throw new Error(`Overture answered ${r.status}`);
    } catch (e) { if (!left) throw e; await new Promise((ok) => setTimeout(ok, 1000)); }
  }
}
const values = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, 'g'))].map((m) => m[1]!);

/** The newest release name, for example 2026-12-16.0. */
export async function latestRelease(): Promise<string> {
  const all = values(await (await get(`${BUCKET}?list-type=2&prefix=release/&delimiter=/`)).text(), 'Prefix').map((p) => /^release\/(\d{4}-\d{2}-\d{2}\.\d+)\/$/.exec(p)?.[1]).filter((x): x is string => !!x);
  const last = all.sort().at(-1);
  if (!last) throw new Error('Overture lists no release');
  return last;
}
/** The row ranges (one a row group) whose box touches the area. */
export function rangesIn(meta: FileMetaData, box: Box): Array<[number, number]> {
  const out: Array<[number, number]> = []; let at = 0;
  for (const g of meta.row_groups) {
    const n = Number(g.num_rows);
    const stat = (name: string) => g.columns.find((c) => c.meta_data?.path_in_schema.join('.') === `bbox.${name}`)?.meta_data?.statistics;
    const [x0, x1, y0, y1] = [stat('xmin')?.min_value, stat('xmax')?.max_value, stat('ymin')?.min_value, stat('ymax')?.max_value].map(Number) as [number, number, number, number];
    if (![x0, x1, y0, y1].every(Number.isFinite)) throw new Error('the Overture files have no position index');
    if (x1 >= box.west && x0 <= box.east && y1 >= box.south && y0 <= box.north) out.push([at, at + n]);
    at += n;
  }
  return out;
}
export const inBox = (b: Box, lat: number, lng: number): boolean => lng >= b.west && lng <= b.east && lat >= b.south && lat <= b.north;

/** Every place of one release inside the box that `pick` keeps. `readers` row groups are read at a time. */
export async function readPlaces<T>(release: string, box: Box, pick: (p: OverturePlace) => T | null, opts: { readers?: number; onProgress?: (done: number, all: number) => void } = {}): Promise<{ places: number; kept: T[] }> {
  const { parquetMetadataAsync, parquetReadObjects } = await import('hyparquet');
  const xml = await (await get(`${BUCKET}?list-type=2&prefix=release/${release}/theme=places/type=place/`)).text();
  const sizes = values(xml, 'Size').map(Number);
  const files = values(xml, 'Key').map((key, i) => ({ key, size: sizes[i]! })).filter((f) => f.key.endsWith('.parquet'));
  if (!files.length) throw new Error('Overture lists no place files');
  const jobs: Array<{ file: AsyncBuffer; metadata: FileMetaData; range: [number, number] }> = [];
  for (const f of files) {
    const file: AsyncBuffer = { byteLength: f.size, slice: async (start, end) => (await get(BUCKET + f.key.split('/').map(encodeURIComponent).join('/'), { range: `bytes=${start}-${(end ?? f.size) - 1}` })).arrayBuffer() };
    const metadata = await parquetMetadataAsync(file, { initialFetchSize: 4_000_000 });
    for (const range of rangesIn(metadata, box)) jobs.push({ file, metadata, range });
  }
  let places = 0, done = 0, next = 0; const kept: T[] = [];
  const reader = async () => {
    for (let i = next++; i < jobs.length; i = next++) {
      const { file, metadata, range } = jobs[i]!;
      const rows = await parquetReadObjects({ file, metadata, columns: COLUMNS, rowStart: range[0], rowEnd: range[1], compressors: { ZSTD: (b) => zstdDecompressSync(b) } }) as Array<Omit<OverturePlace, 'lat' | 'lng'> & { bbox: { xmin: number; ymin: number } }>;
      for (const r of rows) {
        const { xmin: lng, ymin: lat } = r.bbox;
        if (!inBox(box, lat, lng)) continue;
        places++;
        const k = pick({ ...r, lat, lng });
        if (k !== null) kept.push(k);
      }
      opts.onProgress?.(++done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, opts.readers ?? 4) }, reader));
  return { places, kept };
}
/** A release that lost over a quarter of what is live now is broken: do not import it. */
export const looksWhole = (found: number, live: number, least = 100): boolean => found >= Math.max(least, live * 0.75);
