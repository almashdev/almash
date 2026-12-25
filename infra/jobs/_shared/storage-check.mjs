// Runs inside a site's web container (job storage-check): can the site keep a private file on the server? It writes a small
// file to a bucket of its own, reads it back, checks that a stranger cannot, and removes both. Prints yes or no only.
const base = `http://${process.env.ALMASH_BIZ}-storage:5000`, key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '', bucket = 'storage-check';
const auth = { authorization: `Bearer ${key}`, apikey: key }, json = { ...auth, 'content-type': 'application/json' }, file = `${base}/object/${bucket}/a%20b/check.txt`;
let bad = 0;
// the storage's own reason, from its short fields only
const why = async (r) => { const t = await r.text(); try { const j = JSON.parse(t); return `${r.status} ${j.error ?? ''}: ${j.message ?? ''}`.slice(0, 160); } catch { return r.status; } };
const say = (what, ok, status = '') => { console.log(`${what}: ${ok ? 'yes' : `NO ${status}`}`); if (!ok) bad += 1; };
say('service key set', !!key);
console.log(`public storage address set: ${process.env.NEXT_PUBLIC_SUPABASE_URL ? 'yes' : 'no'}`);   // for the sites that reach storage by it
const none = await fetch(file, { headers: auth }); const said = await none.text();
say('a missing file is told apart from a fault', [400, 404].includes(none.status) && /not.?found/i.test(said), none.status);
const made = await fetch(`${base}/bucket`, { method: 'POST', headers: json, body: JSON.stringify({ id: bucket, name: bucket, public: false }) });
say('bucket made', made.ok, made.ok || await why(made));
const put = await fetch(file, { method: 'POST', headers: { ...auth, 'content-type': 'text/plain', 'x-upsert': 'true' }, body: 'kept' });
say('file written', put.ok, put.ok || await why(put));
const got = await fetch(file, { headers: auth });
say('file read back', got.ok && await got.text() === 'kept', got.status);
say('a stranger is refused', !(await fetch(`${base}/object/public/${bucket}/a%20b/check.txt`)).ok && !(await fetch(file)).ok);
const gone = await fetch(file, { method: 'DELETE', headers: auth });
say('file removed', gone.ok, gone.ok || await why(gone));
const drop = await fetch(`${base}/bucket/${bucket}`, { method: 'DELETE', headers: auth });
say('bucket removed', drop.ok, drop.ok || await why(drop));
process.exit(bad ? 1 : 0);
