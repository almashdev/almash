// Prints the distinct normal element names and month values of one station (default 1542) of the ECCC normals collection.
import { getJson } from './lib.mjs';
const stn = process.argv[2] ?? '1542';
const j = await getJson(`https://api.weather.gc.ca/collections/climate-normals/items?STN_ID=${stn}&limit=1000&f=json`);
const by = new Map();
for (const f of j.features) { const p = f.properties; const k = `${p.E_NORMAL_ELEMENT_NAME} [code ${p.NORMAL_CODE}]`; (by.get(k) ?? by.set(k, []).get(k)).push(`${p.MONTH}:${p.VALUE}`); }
for (const [k, v] of by) console.log(`${k} => ${v.join(' ')}`);
console.log(`features ${j.features.length} of ${j.numberMatched}`);
