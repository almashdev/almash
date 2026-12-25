// REQ-119: local businesses of Boook (small stays, boats, jet skis, chauffeurs), from the newest Overture Maps release and from
// each business's own website. Runs in its own container on the server, never in the web process (reading the map files takes
// about 700 MB). Prints counts only: no business name, address, phone or email (the log is public).
//   DATABASE_URL=... node --experimental-strip-types --no-warnings scripts/supply/run.mjs <step>
//   LAST_RELEASE (refresh): the release imported last
//   gta | on | ca   import that area          sites   read the websites that are due, for up to SITE_MINUTES
//   counts          what is live now          refresh the provinces already on the site, when there is a new release, then sites
// Safe to run again. The Admin setting supply_on is the off switch. Nothing here sends an email.
import postgres from 'postgres';
import { CANADA_BOX, latestRelease, looksWhole, ONTARIO_BOX, readPlaces } from '../../packages/kit/src/supply/overture.ts';
import { dedupe, pickLocal } from '../../packages/kit/src/supply/kinds.ts';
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
/** Reads each business's own site, politely: robots.txt first, up to nine pages, one reader a site; then its photos, asked for as our page would (never of a business that said no to them). */
async function sites() {
  const regions = await call(sql`select coalesce(array_agg(distinct region), '{}') as v from app.supply_business where source = 'overture'`);
  const until = Date.now() + MINUTES * 60_000, states = {}, why = {}, photosWhy = {}; let read = 0, emails = 0, prices = 0, proved = 0, facts = 0, withPhotos = 0, photos = 0;
  while (Date.now() < until) {
    const due = await call(sql`select app.supply_sites_due(${regions}, 240) as v`);
    if (!due.length) break;
    const out = []; let next = 0;
    await Promise.all(Array.from({ length: READERS }, async () => {
      for (let i = next++; i < due.length; i = next++) {
        const b = due[i];
        const f = await Promise.race([readSite(b.website, b.kind, { shared: b.shared === true, ...(b.photos === false ? {} : { site: 'https://boook.ca' }) }), new Promise((ok) => setTimeout(() => ok(null), 150_000))]).catch(() => null)
          ?? { state: 'down', email: null, emailUrl: null, noSolicit: false, offers: [], price: null, confirms: false, facts: {}, photos: [], photosUrl: null, why: 'too_slow' };
        states[f.state] = (states[f.state] ?? 0) + 1; read++; if (f.email) emails++; if (f.price) prices++; if (f.confirms) proved++; if (Object.keys(f.facts).length) facts++; if (f.why) why[f.why] = (why[f.why] ?? 0) + 1;
        if (f.photos.length) { withPhotos++; photos += f.photos.length; } if (f.photosWhy) photosWhy[f.photosWhy] = (photosWhy[f.photosWhy] ?? 0) + 1;
        out.push({ id: b.id, state: f.state, email: f.email, emailUrl: f.emailUrl, noSolicit: f.noSolicit, offers: f.offers, price: f.price, confirms: f.confirms, facts: f.facts, photos: f.photos, photos_url: f.photosUrl, reader: READER });
      }
    }));
    await sql`select app.supply_site_result(${sql.json(out)})`;
  }
  return { sites_read: read, states, why, emails, prices, proved, facts, with_photos: withPhotos, photos, photos_why: photosWhy };
}
async function run() {
  if (!(await call(sql`select app.setting_bool('supply_on') as v`))) return { off: true };
  if (step === 'counts') return counts();
  if (step === 'sites') return { ...(await sites()), now: await counts() };
  const release = await latestRelease();
  if (AREAS[step]) return { ...(await importArea(AREAS[step], release)), now: await counts() };
  if (step !== 'refresh') throw new Error('step: gta, on, ca, sites, counts or refresh');
  const regions = await call(sql`select coalesce(array_agg(distinct region), '{}') as v from app.supply_business where source = 'overture'`);
  const done = regions.length && release !== last ? await importArea({ box: CANADA_BOX, regions, whole: true }, release) : { release, unchanged: true };
  return { ...done, ...(await sites()), now: await counts() };
}
// a reader that is still waiting on a dead site must not hold the job open
try { console.log(JSON.stringify(await run())); } catch (e) { console.error(e instanceof Error ? e.message : 'failed'); process.exitCode = 1; } finally { await sql.end({ timeout: 5 }); process.exit(); }
