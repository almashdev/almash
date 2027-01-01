# @almash/kit/crypto-coins

The shared open list of cryptocurrencies (about 10,800: CoinGecko ids, name, symbol, the networks it runs on), so TokenRocket and PiggyBank build their coin pages from one list. `import { loadCoins } from '@almash/kit/crypto-coins'`.

Data: `data/crypto-coins/coins.tsv.gz`, tab separated, no header: `slug (CoinGecko id), name, symbol, EVM chain ids (comma)`. Built by `node bin/build-crypto-coins.mjs [all.json path or url]` from the open token lists at github.com/viaprotocol/tokenlists plus a short list of native coins. Names with links, markup or over 40 characters are dropped. The list has no price or rank: a brand decides what is indexable from its own gate, and never prints a market figure from it.

API: `loadCoins()`, `createCoins(rows)`, `parseCoins(text)`; a coin is `{ slug, name, symbol, networks[] }`. `NETWORK_NAMES` maps the chain ids it knows.
