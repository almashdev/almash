// REQ-119, REQ-124: local businesses of Boook (small stays, boats, jet skis, chauffeurs), from the newest Overture Maps release,
// from Quebec's public tourism registry (ca and refresh) and from each business's own website. Runs in its own container on the server, never in the web process (reading the map files takes
// about 700 MB). Prints counts only: no business name, address, phone or email (the log is public).
//   DATABASE_URL=... node --experimental-strip-types --no-warnings scripts/supply/run.mjs <step>
//   LAST_RELEASE (refresh): the release imported last, and the rules it was read with (readMark)
//   gta | on | ca   import that area          sites   read the websites that are due, for up to SITE_MINUTES
//   counts          what is live now          refresh the provinces already on the site, when there is a new release, then sites
// Safe to run again. The Admin setting supply_on is the off switch. Nothing here sends an email.
import postgres from 'postgres';
import { CANADA_BOX, latestRelease, looksWhole, ONTARIO_BOX, readPlaces } from '../../packages/kit/src/supply/overture.ts';
import { dedupe, pickLocal, readMark } from '../../packages/kit/src/supply/kinds.ts';
import { QC_FILES, registryRows } from '../../packages/kit/src/supply/registry-qc.ts';
import { READER, readSite } from '../../packages/kit/src/supply/site-read.ts';

const step = process.argv[2], last = process.env.LAST_RELEASE;
const AREAS = { gta: { box: { west: -80.3, south: 43.2, east: -78.4, north: 44.5 }, regions: ['ON'], whole: false }, on: { box: ONTARIO_BOX, regions: ['ON'], whole: true },
  ca: { box: CANADA_BOX, regions: ['ON', 'QC', 'BC', 'AB', 'MB', 'SK', 'NS', 'NB', 'PE', 'NL', 'YT', 'NT', 'NU'], whole: true } };
const MINUTES = Number(process.env.SITE_MINUTES ?? 150), READERS = 24;
const sql = postgres(process.env.DATABASE_URL, { max: 2, onnotice: () => {} });
const call = async (q) => (await q)[0].v;
const counts = () => call(sql`select app.supply_counts() as v`);

async function importArea({ box, regions, whole }, release) {
  const { places, kept } = await readPlaces(release, box, pickLocal);
  const rows = dedupe(kept).filter((r) => r.country === 'CA' && regions.includes(r.region));
  const now = await sql`select region, count(*)::int as n from app.supply_business where source = 'overture' and status = 'listed' and customer_id is null and region in ${sql(regions)} group by region`;
  const live = now.reduce((n, r) => n + r.n, 0);
  const listed = rows.filter((r) => r.listed).length;
  // a business missing from a release is hidden, so a broken release must not empty the site
  if (whole && !looksWhole(listed, live)) throw new Error(`${release}: only ${listed} businesses among ${places} places (${live} are live), nothing imported`);
  // each run has its own mark, so a business that our own rules now leave out is hidden too, not only one the map dropped
  const mark = `${release} ${new Date().toISOString().slice(0, 16)}`, sum = { new: 0, same: 0, skipped: 0 };
  for (let i = 0; i < rows.length; i += 500) {
    const r = await call(sql`select app.supply_import(${sql.json({ release: mark, rows: rows.slice(i, i + 500) })}) as v`);
    for (const k of Object.keys(sum)) sum[k] += r[k];
  }
  // only a whole province can say that something is gone: one that came in short keeps what it has
  const full = whole ? now.filter((r) => looksWhole(rows.filter((x) => x.listed && x.region === r.region).length, r.n, 1)).map((r) => r.region) : [];
  const gone = full.length ? (await call(sql`select app.supply_import_done(${mark}, ${full}) as v`)).hidden_now : 0;
  return { release, places, found: rows.length, ...sum, gone, short: whole ? now.length - full.length : 0, live_now: (await counts()).listed };
}
/** Quebec's public tourism registry: new every week, only establishments with a valid registration. A failed read changes nothing and does not stop the rest. */
async function registry() {
  try {
    const files = Object.fromEntries(await Promise.all(Object.entries(QC_FILES).map(async ([k, url]) => {
      const res = await fetch(url, { signal: AbortSignal.timeout(180_000) });
      if (!res.ok) throw new Error(`the registry file ${k} answered ${res.status}`);
      return [k, await res.text()];
    })));
    const rows = registryRows(files), live = await call(sql`select count(*)::int as v from app.supply_business where registry_id is not null`);
    if (!looksWhole(rows.length, live)) throw new Error(`the registry has only ${rows.length} businesses (${live} are known), nothing imported`);
    const mark = `qc ${new Date().toISOString().slice(0, 16)}`, sum = { new: 0, joined: 0, same: 0, skipped: 0 };
    // all or nothing: a read that the database refuses leaves the site as it was
    return await sql.begin(async (tx) => {
      for (let i = 0; i < rows.length; i += 500) { const r = (await tx`select app.supply_registry_import(${tx.json({ release: mark, rows: rows.slice(i, i + 500) })}) as v`)[0].v; for (const k of Object.keys(sum)) sum[k] += r[k]; }
      return { found: rows.length, ...sum, gone: (await tx`select app.supply_registry_done(${mark}) as v`)[0].v };
    });
  } catch (e) { return { failed: e instanceof Error ? e.message.slice(0, 200) : 'failed' }; }
}
/** Reads each business's own site, politely: robots.txt first, up to nine pages, one reader a site; then its photos, asked for as our page would (never of a business that said no to them). */
async function sites() {
  const regions = await call(sql`select coalesce(array_agg(distinct region), '{}') as v from app.supply_business where source in ('overture', 'registry')`);
  const until = Date.now() + MINUTES * 60_000, states = {}, why = {}, photosWhy = {}; let read = 0, emails = 0, prices = 0, proved = 0, facts = 0, withPhotos = 0, photos = 0, reread = 0, sure = 0;
  // after the sites that are due: those a better reader may now find the business's own address on, once for each reader. A refusal
  // of a person's address, or of any other kind, stays as it is, and Quebec waits for an email in French.
  const again = () => sql`select id, website, kinds[1] as kind, not photos_off as photos, app.supply_site_shared(id, website) as shared from app.supply_business b
    where status = 'listed' and customer_id is null and website is not null and site_state = 'ok' and site_reader < ${READER} and region = any (${regions}) and region <> 'QC'
      and app.supply_mail_block(b) in ('its website shows no address', 'the page may show the address of somebody else')
    order by region <> 'ON', site_checked_at, id limit 240`;
  while (Date.now() < until) {
    let due = await call(sql`select app.supply_sites_due(${regions}, 240) as v`);
    if (!due.length) { due = await again(); reread += due.length; }
    if (!due.length) break;
    const out = []; let next = 0;
    await Promise.all(Array.from({ length: READERS }, async () => {
      for (let i = next++; i < due.length; i = next++) {
        const b = due[i];
        const f = await Promise.race([readSite(b.website, b.kind, { shared: b.shared === true, ...(b.photos === false ? {} : { site: 'https://boook.ca' }) }), new Promise((ok) => setTimeout(() => ok(null), 150_000))]).catch(() => null)
          ?? { state: 'down', email: null, emailUrl: null, emailSure: false, noSolicit: false, offers: [], price: null, confirms: false, facts: {}, photos: [], photosUrl: null, why: 'too_slow' };
        states[f.state] = (states[f.state] ?? 0) + 1; read++; if (f.email) emails++; if (f.emailSure) sure++; if (f.price) prices++; if (f.confirms) proved++; if (Object.keys(f.facts).length) facts++; if (f.why) why[f.why] = (why[f.why] ?? 0) + 1;
        if (f.photos.length) { withPhotos++; photos += f.photos.length; } if (f.photosWhy) photosWhy[f.photosWhy] = (photosWhy[f.photosWhy] ?? 0) + 1;
        out.push({ id: b.id, state: f.state, email: f.email, emailUrl: f.emailUrl, email_sure: f.emailSure, noSolicit: f.noSolicit, offers: f.offers, price: f.price, confirms: f.confirms, facts: f.facts, photos: f.photos, photos_url: f.photosUrl, reader: READER });
      }
    }));
    await sql`select app.supply_site_result(${sql.json(out)})`;
  }
  return { sites_read: read, reread, states, why, emails, emails_sure: sure, prices, proved, facts, with_photos: withPhotos, photos, photos_why: photosWhy };
}
async function run() {
  if (!(await call(sql`select app.setting_bool('supply_on') as v`))) return { off: true };
  if (step === 'counts') return counts();
  if (step === 'sites') return { ...(await sites()), now: await counts() };
  const release = await latestRelease();
  if (AREAS[step]) return { ...(await importArea(AREAS[step], release)), ...(step === 'ca' ? { registry: await registry() } : {}), now: await counts() };
  if (step !== 'refresh') throw new Error('step: gta, on, ca, sites, counts or refresh');
  const regions = await call(sql`select coalesce(array_agg(distinct region), '{}') as v from app.supply_business where source in ('overture', 'registry')`);
  const done = regions.length && readMark(release) !== last ? { ...(await importArea({ box: CANADA_BOX, regions, whole: true }, release)), release: readMark(release) } : { release: readMark(release), unchanged: true };
  return { ...done, registry: await registry(), ...(await sites()), now: await counts() };
}
// a reader that is still waiting on a dead site must not hold the job open
try { console.log(JSON.stringify(await run())); } catch (e) { console.error(e instanceof Error ? e.message : 'failed'); process.exitCode = 1; } finally { await sql.end({ timeout: 5 }); process.exit(); }
