import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import path from 'node:path';
/** EVM chain ids the list names, with the network name a page may print. A coin with no known network is a coin on its own network (Bitcoin) or on one we do not name. */
export const NETWORK_NAMES = {
    1: 'Ethereum', 10: 'Optimism', 25: 'Cronos', 56: 'BNB Chain', 66: 'OKC', 100: 'Gnosis Chain', 128: 'HECO', 137: 'Polygon', 250: 'Fantom', 288: 'Boba Network', 321: 'KCC', 592: 'Astar', 1284: 'Moonbeam', 1285: 'Moonriver',
    2222: 'Kava', 4689: 'IoTeX', 8453: 'Base', 9001: 'Evmos', 42161: 'Arbitrum', 42220: 'Celo', 43114: 'Avalanche C-Chain', 1313161554: 'Aurora', 1666600000: 'Harmony'
};
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export function parseCoins(text) {
    const out = [];
    for (const line of text.split('\n')) {
        if (!line)
            continue;
        const [slug, name, symbol, ids = ''] = line.split('\t');
        if (!slug || !name || !symbol)
            continue;
        out.push({ slug, name, symbol, networks: ids ? ids.split(',').map((n) => NETWORK_NAMES[Number(n)]).filter((n) => !!n) : [] });
    }
    return out;
}
export function createCoins(rows) {
    const by = new Map(rows.map((r) => [r.slug, r]));
    return { all: () => rows, bySlug: (s) => (SLUG.test(s) && s.length <= 60 ? by.get(s) ?? null : null), count: () => rows.length };
}
/** Reads packages/kit/data/crypto-coins/coins.tsv.gz (or the same file in `dir`). */
export function loadCoins(dir) {
    const d = dir ?? path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'data', 'crypto-coins');
    return createCoins(parseCoins(gunzipSync(readFileSync(path.join(d, 'coins.tsv.gz'))).toString('utf8')));
}
