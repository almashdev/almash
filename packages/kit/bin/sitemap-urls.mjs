// The pages of a site's sitemaps, sampled: for the checks that open one page of each kind (seo-overflow, page-duplication).
const get = async (u) => { const r = await fetch(u, { redirect: 'follow' }); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.text(); };
const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

// the site's own path for a sitemap URL (sitemaps name the live origin; the check runs against BASE)
const localTo = (base) => (u) => { try { const x = new URL(u); return base + x.pathname + x.search; } catch { return null; } };

// The sitemap files are sampled, not all read: round robin over their families (files of one family hold the same page
// shapes), at most --max-files, 4 at a time, 60 s each. A brand with
// millions of URLs is sampled in about a minute instead of reading every file (Dec 6: 106 files took 28 minutes).
export async function sitemapUrls(BASE, MAX_FILES = 16) {
  const local = localTo(BASE);
  const robots = await get(`${BASE}/robots.txt`).catch(() => '');
  let level = [...robots.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => local(m[1])).filter(Boolean);
  if (!level.length) level = [`${BASE}/sitemap.xml`];
  const once = (f) => Promise.race([get(f), new Promise((_, no) => setTimeout(() => no(new Error(`${f}: timeout`)), 60000))]);
  // a file that is refused once (a site still waking up after its deploy) is asked for twice more, as a search engine does; what stays refused is said
  const read = async (f) => { for (let n = 1; ; n++) { try { return await once(f); } catch (e) { console.error(`sitemap, try ${n}: ${e.message}${e.cause?.code ? ` (${e.cause.code})` : ''}`); if (n === 3) return ''; await new Promise((r) => setTimeout(r, n * 5000)); } } };
  // a family is the file's folder and the first two words of its name, digits dropped: sitemap-places-bodyshop.brake.1.xml and
  // sitemap-places-detailing.wash.2.xml are "sitemap-places", sitemaps/core-7.xml is "sitemaps/core"
  const family = (f) => { const p = new URL(f).pathname; const dir = p.slice(0, p.lastIndexOf('/') + 1); return dir + p.slice(dir.length).replace(/\d+/g, '').split(/[-._]+/).filter(Boolean).slice(0, 2).join('-'); };
  const seen = new Set(); const pages = []; let files = 0;
  // level by level: an index found among the files read adds its own files to the next round
  for (let depth = 0; level.length && depth < 4 && files < MAX_FILES; depth++) {
    // round robin over the families (the first file of each, then the second of each, ...), so a small budget still sees
    // every family and a large one sees more of each
    const by = new Map(); for (const f of level) if (!seen.has(f)) (by.get(family(f)) ?? by.set(family(f), []).get(family(f))).push(f);
    const lists = [...by.values()]; const pick = [];
    for (let r = 0; pick.length < MAX_FILES - files && lists.some((l) => l.length > r); r++) for (const l of lists) if (l[r] && pick.length < MAX_FILES - files) pick.push(l[r]);
    files += pick.length; pick.forEach((f) => seen.add(f));
    const next = [];
    for (let i = 0; i < pick.length; i += 4) {
      for (const xml of await Promise.all(pick.slice(i, i + 4).map(read))) {
        const to = /<sitemapindex/.test(xml) ? next : pages;
        for (const u of locs(xml)) { const l = local(u); if (l) to.push(l); }
      }
    }
    level = next;
  }
  return pages;
}

// a shape is the path with every slug after the first segment as a wildcard: /cars/toyota/rav4/2023 -> /cars/*/*/*
export const shape = (u) => { const p = new URL(u).pathname.split('/').filter(Boolean); return '/' + p.map((s, i) => (i === 0 ? s : '*')).join('/'); };
