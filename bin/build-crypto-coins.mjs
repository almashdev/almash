#!/usr/bin/env node
// Builds data/crypto-coins/coins.tsv.gz: one row per coin, from the open multi-chain token lists at
// github.com/viaprotocol/tokenlists (all_tokens/all.json, themselves built from CoinGecko, 1inch and others) plus the native coins below.
// Usage: node bin/build-crypto-coins.mjs [path-or-url of all.json]. The cloud build machines reach raw.githubusercontent.com only.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2] ?? 'https://raw.githubusercontent.com/viaprotocol/tokenlists/main/all_tokens/all.json';
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'crypto-coins', 'coins.tsv.gz');
const text = /^https?:/.test(src) ? await (await fetch(src)).text() : readFileSync(src, 'utf8');
const lists = JSON.parse(text);

// EVM chain ids we name on pages. Test networks and chains whose id we cannot name for certain are left out.
const KNOWN = new Set([1, 10, 25, 56, 66, 100, 128, 137, 250, 288, 321, 592, 1284, 1285, 2222, 4689, 8453, 9001, 42161, 42220, 43114, 1313161554, 1666600000]);
const NATIVE = [['bitcoin', 'Bitcoin', 'BTC'], ['ripple', 'XRP', 'XRP'], ['cardano', 'Cardano', 'ADA'], ['dogecoin', 'Dogecoin', 'DOGE'], ['tron', 'TRON', 'TRX'], ['polkadot', 'Polkadot', 'DOT'],
  ['litecoin', 'Litecoin', 'LTC'], ['bitcoin-cash', 'Bitcoin Cash', 'BCH'], ['stellar', 'Stellar', 'XLM'], ['monero', 'Monero', 'XMR'], ['cosmos', 'Cosmos Hub', 'ATOM'], ['near', 'NEAR Protocol', 'NEAR'],
  ['algorand', 'Algorand', 'ALGO'], ['hedera-hashgraph', 'Hedera', 'HBAR'], ['internet-computer', 'Internet Computer', 'ICP'], ['aptos', 'Aptos', 'APT'], ['sui', 'Sui', 'SUI'], ['the-open-network', 'Toncoin', 'TON'],
  ['kaspa', 'Kaspa', 'KAS'], ['zcash', 'Zcash', 'ZEC'], ['dash', 'Dash', 'DASH'], ['tezos', 'Tezos', 'XTZ'], ['filecoin', 'Filecoin', 'FIL'], ['vechain', 'VeChain', 'VET'], ['iota', 'IOTA', 'IOTA'],
  ['neo', 'Neo', 'NEO'], ['ethereum-classic', 'Ethereum Classic', 'ETC'], ['flow', 'Flow', 'FLOW'], ['arweave', 'Arweave', 'AR'], ['solana', 'Solana', 'SOL'], ['ethereum', 'Ethereum', 'ETH'], ['binancecoin', 'BNB', 'BNB'],
  ['avalanche-2', 'Avalanche', 'AVAX'], ['matic-network', 'Polygon', 'POL'], ['the-graph', 'The Graph', 'GRT'], ['celestia', 'Celestia', 'TIA'], ['sei-network', 'Sei', 'SEI'], ['injective-protocol', 'Injective', 'INJ']];

const BAD = /https?:|www\.|t\.me|@|\.(com|io|net|org|xyz|app|finance)\b|[<>"`\\]/i;
const coins = new Map();
const put = (id, name, symbol, chain) => {
  name = String(name ?? '').trim().replace(/\s+/g, ' '); symbol = String(symbol ?? '').trim();
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 60 || name.length < 2 || name.length > 40 || symbol.length < 1 || symbol.length > 12 || BAD.test(name) || BAD.test(symbol) || /[\t\n]/.test(name + symbol)) return;
  const c = coins.get(id) ?? coins.set(id, { name, symbol, chains: new Set() }).get(id);
  if (chain !== null && KNOWN.has(chain)) c.chains.add(chain);
};
for (const [id, name, symbol] of NATIVE) put(id, name, symbol, null);
for (const [cid, rows] of Object.entries(lists)) for (const t of rows) if (t.coingeckoId) put(t.coingeckoId, t.name, t.symbol, Number(cid));
const lines = [...coins.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([id, c]) => [id, c.name, c.symbol, [...c.chains].sort((a, b) => a - b).join(',')].join('\t'));
writeFileSync(out, gzipSync(lines.join('\n') + '\n', { level: 9 }));
console.log(`${lines.length} coins written to ${out}`);
