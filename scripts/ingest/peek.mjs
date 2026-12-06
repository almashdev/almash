// Prints the first N characters of each URL (first arg is N). Used to read an API's real shape before writing its script.
const [n, ...urls] = process.argv.slice(2);
for (const u of urls) {
  try {
    const r = await fetch(u, { redirect: 'follow', headers: { 'user-agent': 'almash-ingest/1 (open data loader)' } });
    const t = await r.text();
    console.log(`=== ${r.status} ${r.headers.get('content-type')} ${t.length} chars ${u}\n${t.slice(0, Number(n))}`);
  } catch (e) { console.log(`=== ERR ${u} ${e.cause?.code ?? e.message}`); }
}
