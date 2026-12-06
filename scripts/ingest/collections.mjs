// Lists the collection ids of the ECCC geomet OGC API that match a pattern. Usage: collections.mjs <regex>
import { getJson } from './lib.mjs';
const re = new RegExp(process.argv[2] ?? 'climate', 'i');
const j = await getJson('https://api.weather.gc.ca/collections?f=json');
for (const c of j.collections) if (re.test(c.id) || re.test(c.title ?? '')) console.log(`${c.id} | ${c.title} | ${(c.description ?? '').slice(0, 140)}`);
