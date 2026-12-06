// Lists StatCan tables whose title matches a pattern (WDS getAllCubesListLite). Usage: node discover-statcan.mjs <regex>
import { getJson } from './lib.mjs';
const re = new RegExp(process.argv[2] ?? 'census subdivision', 'i');
const all = await getJson('https://www150.statcan.gc.ca/t1/wds/rest/getAllCubesListLite');
let n = 0;
for (const c of all) { const t = c.cubeTitleEn ?? ''; if (/^98100/.test(c.productId ?? String(c.cubeTitleEn)) || /^98100/.test(String(c.productId)) ) if (re.test(t)) { console.log(c.productId, '|', t, '| dims', c.dimensions?.length ?? ''); n++; } }
console.log(`${all.length} cubes, ${n} shown`);
