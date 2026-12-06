// Lists the datasets and resource URLs that open.canada.ca returns for a search. Usage: ckan.mjs "<query>" [rows]
import { getJson } from './lib.mjs';
const [q, rows = '8'] = process.argv.slice(2);
const r = await getJson(`https://open.canada.ca/data/api/action/package_search?q=${encodeURIComponent(q)}&rows=${rows}`);
for (const p of r.result.results) {
  console.log(`## ${p.title_translated?.en ?? p.title} | ${p.id}`);
  for (const x of p.resources ?? []) console.log(`   ${x.format} ${x.url} | ${(x.name_translated?.en ?? x.name ?? '').slice(0, 80)}`);
}
