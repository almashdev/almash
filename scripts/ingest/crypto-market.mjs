// Per-coin market facts for the coin pages (REQ-070): CoinGecko categories and DefiLlama chains and TVL.
// Row key = CoinGecko coin id (the id column of kit data/crypto-coins/coins.tsv.gz). Every row says where each value came from:
//   { categories: [name], categoriesSrc: 'coingecko', chains: [name], tvlUsd, tvlSrc: 'defillama', defillamaCategory, asOf: 'YYYY-MM-DD' }
// A value that the sources do not give is left out. The runner (ingest.yml) reaches both sites; the dev sandbox does not.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { getJson, writeDataset } from './lib.mjs';

const asOf = new Date().toISOString().slice(0, 10);
const ours = new Set(gunzipSync(readFileSync(path.resolve(import.meta.dirname, '../../packages/kit/data/crypto-coins/coins.tsv.gz'))).toString('utf8').split('\n').map((l) => l.split('\t')[0]).filter(Boolean));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = {};
const row = (id) => (rows[id] ??= { asOf });

// DefiLlama: one call lists every protocol with its gecko id, category, chains and TVL.
const protocols = await getJson('https://api.llama.fi/protocols');
let defi = 0;
for (const p of protocols) {
  const id = p.gecko_id; if (!id || !ours.has(id)) continue;
  const r = row(id); defi++;
  if (typeof p.tvl === 'number') { r.tvlUsd = Math.round((r.tvlUsd ?? 0) + p.tvl); r.tvlSrc = 'defillama'; }
  if (p.category && !r.defillamaCategory) r.defillamaCategory = p.category;
  if (Array.isArray(p.chains) && p.chains.length) r.chains = [...new Set([...(r.chains ?? []), ...p.chains])].slice(0, 40);
}
console.log(`defillama: ${defi} protocols matched to our coins`);

// CoinGecko: the coins of each category (free API, paced; a 429 waits a minute).
async function cg(url) {
  for (let i = 0; i < 6; i++) {
    try { return await getJson(url, { tries: 1 }); } catch (e) { if (!/^429/.test(String(e.message))) { if (i >= 2) throw e; } await sleep(60000); }
  }
  throw new Error(`coingecko kept refusing ${url}`);
}
const cats = await cg('https://api.coingecko.com/api/v3/coins/categories/list');
console.log(`coingecko: ${cats.length} categories`);
let calls = 0, tagged = 0;
for (const c of cats) {
  for (let page = 1; page <= 8; page++) {
    let list;
    try { list = await cg(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&category=${encodeURIComponent(c.category_id)}&per_page=250&page=${page}`); } catch (e) { console.log(`skip ${c.category_id} p${page}: ${e.message}`); break; }
    calls++; await sleep(4500);
    for (const m of list) if (ours.has(m.id)) { const r = row(m.id); (r.categories ??= []).push(c.name); r.categoriesSrc = 'coingecko'; tagged++; }
    if (list.length < 250) break;
  }
}
console.log(`coingecko: ${calls} calls, ${tagged} coin-category pairs`);
for (const r of Object.values(rows)) if (r.categories) r.categories = r.categories.slice(0, 30);
writeDataset('crypto-market', { name: 'CoinGecko (categories) and DefiLlama (chains, TVL)', url: 'https://www.coingecko.com/en/categories', licence: 'CoinGecko public API terms and DefiLlama public API: attribution required, no redistribution of raw feeds', vintage: asOf }, rows);
