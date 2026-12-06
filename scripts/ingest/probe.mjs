// Reports which open-data hosts a runner can reach and what they answer (used to pick real download URLs).
const urls = process.argv.slice(2);
for (const u of urls) {
  try {
    const r = await fetch(u, { method: 'GET', redirect: 'follow', headers: { 'user-agent': 'almash-ingest/1 (open data loader)', range: 'bytes=0-1500' } });
    const t = (await r.text()).replace(/\s+/g, ' ').slice(0, 300);
    console.log(`${r.status} ${r.headers.get('content-type')} ${r.headers.get('content-length') ?? ''} ${u}\n   ${t}`);
  } catch (e) { console.log(`ERR ${u} ${e.cause?.code ?? e.message}`); }
}
