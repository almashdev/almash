import { guardedBytes, type BytesPage, type FetchOptions } from './guarded-fetch.ts';
import { robotsAllows, stripBlocks } from './site-read.ts';

// The photos a business shows of its own things on its own website (REQ-129). Only their addresses are kept: a page loads each
// photo from the business's own address, beside a credit and a link to the page it stands on. A site is left out when its
// robots.txt, its robots tags or its terms say no, or when it does not serve its photos to a page of ours: we say who asks and
// never go around that. Logos, stock photos, marketplaces and pictures that say they show people are left out.
export const MAX_PHOTOS = 30;
export interface Photo { src: string; alt: string }

const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const un = (s: string) => s.replace(/&amp;|&#0?38;/gi, '&').replace(/&quot;|&#34;/gi, '"').replace(/&#0?39;|&apos;/gi, "'");
const attr = (tag: string, name: string): string => { const m = new RegExp(`\\s${name}\\s?=\\s?(?:"([^"]{0,6000})"|'([^']{0,6000})'|([^\\s"'>]{1,600}))`, 'i').exec(tag); return m ? un(m[1] ?? m[2] ?? m[3] ?? '').trim() : ''; };
// marketplaces, map and social sites, and stock libraries: never a business's own photo, whoever shows it
const NOT_HOST = /(^|\.)(airbnb|muscache|vrbo|homeaway|expedia|trvl-media|booking|bstatic|tripadvisor|tacdn|yelp|yelpcdn|kijiji|ebayimg|ebay|craigslist|facebook|fbcdn|fbsbx|instagram|cdninstagram|pinterest|pinimg|twitter|twimg|googleusercontent|ggpht|google|gstatic|googleapis|ytimg|youtube|vimeocdn|shutterstock|istockphoto|gettyimages|depositphotos|alamy|dreamstime|123rf|bigstockphoto|adobestock|ftcdn|stocksy|unsplash|pexels|pixabay|freepik|placehold|placeholder|dummyimage|picsum|gravatar|amazon|media-amazon|ssl-images-amazon|walmartimages|homedepot|thdstatic|wayfair|getyourguide|viator|fareharbor)\.[a-z]{2,3}(\.[a-z]{2})?$/i;
const NOT_FILE = /(?<![a-z])(logos?|icons?|favicon|sprites?|avatars?|badges?|awards?|seals?|payments?|visa|mastercard|amex|paypal|interac|qr ?codes?|placeholders?|no ?image|noimage|image ?coming|coming ?soon|not ?available|default ?image|blank|spacer|pixel|transparent|loading|loader|spinner|arrows?|buttons?|btn|banners?|bg|background|pattern|textures?|divider|flags?|stars?|ratings?|reviews?|testimonials?|maps?|screenshots?|certificat\w*|coupons?|gift ?cards?|social|facebook|instagram|twitter|youtube|tripadvisor|airbnb|google|yelp|bbb|chamber|sponsors?|partners?|brands?|flyers?|posters?|brochures?|menus?|floor ?plans?|shutterstock|istock\w*|adobe ?stock|getty\w*|depositphotos|dreamstime|stock ?photos?|unsplash|pexels|pixabay|freepik|captcha|widget|emoji|smiley)(?![a-z])/i;
// pictures that say they show people
const PEOPLE = /(?<![a-z])(teams?|staff|crew|owners?|founders?|president|manager|portraits?|headshots?|selfies?|persons?|people|m[ae]n|wom[ae]n|gu?ys?|girls?|boys?|ladies|lady|couples?|brides?|grooms?|newlyweds?|bridal party|family|families|kids?|child(?:ren)?|bab(?:y|ies)|guests?|customers?|clients?|friends?|models?|employees?|captain [a-z]+|chef|smiling|equipe|famille|enfants?|homme|femme|mariee?s?|proprietaires?)(?![a-z])/i;
const NEARBY = /(?<![a-z])(attractions?|things to do|nearby|downtown|city ?scape|skyline|activities|activites|wildlife|moose|bear|whales?|deer|sunset|weather)(?![a-z])/i;
const fileOf = (u: URL): string => { let p = u.pathname; try { p = decodeURIComponent(p); } catch { /* as written */ } const s = p.split('/').filter(Boolean); return plain((/^v1$|mv2/.test(s[2] ?? '') || /wixstatic/.test(u.hostname) ? s.at(-1) ?? '' : s.slice(-1)[0] ?? '').replace(/\.\w{3,4}$/, '')); };
/** The address without its size, so one photo in five sizes counts once. */
export const photoKey = (src: string): string => { const u = new URL(src), wix = /wixstatic\.com$/.test(u.hostname) ? /^\/media\/[^/]+/.exec(u.pathname)?.[0] : null; return (u.hostname + (wix ?? u.pathname.replace(/-(?:\d{2,4}x\d{2,4}|scaled)(?=\.\w{3,4}$)/, '').replace(/_(?:\d{1,4}x\d{0,4}|pico|icon|thumb|small|compact|medium|large|grande|master)(?:_crop_\w+)?(?=\.\w{3,4}$)/, ''))).toLowerCase(); };

/** A photo's own https address, or null when it is not a photo we may show. `words`: its description on the page. */
export function photoAddress(raw: string, base: URL, words = '', nouns = ''): string | null {
  let u: URL; try { u = new URL(un(raw.trim()), base); } catch { return null; }
  if (u.protocol === 'http:' && base.protocol === 'https:') u.protocol = 'https:';
  if (u.protocol !== 'https:' || u.port || u.username || !u.hostname.includes('.') || NOT_HOST.test(u.hostname)) return null;
  u.hash = '';
  if (/wixstatic\.com$/.test(u.hostname)) { const id = /^\/media\/([^/]+\.(?:jpe?g|png|webp))/i.exec(u.pathname)?.[1]; if (!id) return null; u.pathname = `/media/${id}/v1/fit/w_1200,h_1200,q_85/photo.${id.split('.').at(-1)!.toLowerCase()}`; }
  else if (/(^|\.)shopify\.com$/.test(u.hostname) || /^\/cdn\/shop\//.test(u.pathname)) u.searchParams.set('width', '1200');
  else if (/squarespace(-cdn)?\.com$/.test(u.hostname)) u.search = '?format=1000w';
  if (/\.(svg|gif|ico|bmp|avif|heic|pdf|mp4|webm)$/i.test(u.pathname) || u.href.length > 600 || /[\s<>"'\\]/.test(u.href)) return null;
  // a word that names the thing itself is no reason to refuse it ("Baby swing", "Portrait lens")
  const own = new Set(plain(nouns).split(' ')), said = `${fileOf(u)} | ${plain(words)}`.split(' ').filter((w) => !own.has(w)).join(' ');
  return NOT_FILE.test(said) || PEOPLE.test(said) || NEARBY.test(said) ? null : u.href;
}
const biggest = (set: string): string => { let best = '', top = 0; for (const p of set.split(/,\s+/).slice(0, 20)) { const m = /^(\S+)\s+(\d{2,5})w$/.exec(p.trim()), n = Number(m?.[2] ?? 0); if (m && n > top && n <= 2000) { best = m[1]!; top = n; } } return best; };
const IMG = /<img\s[^<>]{0,12000}>/gi, BACK = /background(?:-image)?\s?:\s?[^;"'<>()]{0,60}url\(\s?(?:&quot;|["'])?([^"'()\s]{5,600}?)(?:&quot;|["'])?\s?\)/gi;
/** Every photo in a piece of a page, in its order; the small ones by their own say are left out. */
export function photosIn(html: string, base: URL, nouns = ''): Photo[] {
  const clean = stripBlocks(html), out: Array<Photo & { at: number }> = [];
  for (const m of [...clean.matchAll(IMG)].slice(0, 400)) {
    const t = m[0], w = Number(/^\d+/.exec(attr(t, 'width'))?.[0] ?? 0), h = Number(/^\d+/.exec(attr(t, 'height'))?.[0] ?? 0), alt = attr(t, 'alt') || attr(t, 'title');
    if ((w > 1 && w < 200) || (h > 1 && h < 130) || (w && h && (w / h > 3.2 || h / w > 2.4))) continue;
    const src = [biggest(attr(t, 'data-srcset') || attr(t, 'data-lazy-srcset') || attr(t, 'srcset')), attr(t, 'data-large_image'), attr(t, 'data-src'), attr(t, 'data-lazy-src'), attr(t, 'data-original'), attr(t, 'src')].find((s) => s && !s.startsWith('data:'));
    const a = src ? photoAddress(src, base, `${alt} ${attr(t, 'class')}`, nouns) : null; if (a) out.push({ src: a, alt: alt.slice(0, 120), at: m.index });
  }
  for (const m of [...clean.matchAll(BACK)].slice(0, 100)) { const a = photoAddress(m[1]!, base, '', nouns); if (a) out.push({ src: a, alt: '', at: m.index }); }
  return unique(out.sort((a, b) => a.at - b.at).map(({ src, alt }) => ({ src, alt })));
}
export function unique(list: Photo[]): Photo[] { const seen = new Set<string>(); return list.filter((p) => { const k = photoKey(p.src); return seen.has(k) ? false : (seen.add(k), true); }); }
/** The picture that the page names as its own: og:image, else twitter:image. */
export function sharedPhoto(html: string, base: URL, nouns = ''): Photo | null {
  const metas = [...html.slice(0, 400_000).matchAll(/<meta\s[^<>]{0,2000}>/gi)].slice(0, 200).map((m) => m[0]);
  for (const k of [/^og:image(:secure_url|:url)?$/i, /^twitter:image(:src)?$/i]) for (const t of metas) if (k.test(attr(t, 'property') || attr(t, 'name'))) { const a = photoAddress(attr(t, 'content'), base, '', nouns); if (a) return { src: a, alt: '' }; }
  return null;
}
/** The addresses in the `image` field of product or business data. */
export function dataPhotos(v: unknown, base: URL, nouns = ''): Photo[] {
  return unique([v].flat(2).slice(0, 60).map((x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? String((x as Record<string, unknown>).contentUrl ?? (x as Record<string, unknown>).url ?? (x as Record<string, unknown>).src ?? '') : '')).filter(Boolean).map((s) => photoAddress(s, base, '', nouns)).filter((s): s is string => !!s).map((src) => ({ src, alt: '' })));
}
const common = new Set('rental rentals rent with and the for pour avec location foot feet inch pack size small large black white blue green'.split(' '));
/** Whether a photo's file name or description names the thing. */
export function showsThing(p: Photo, name: string): boolean {
  const said = ` ${fileOf(new URL(p.src))} ${plain(p.alt)} `; const words = plain(name).split(' ').filter((w) => w.length >= 4 && !common.has(w)).map((w) => (w.length > 4 ? w.replace(/e?s$/, '') : w));
  return words.length > 0 && words.filter((w) => said.includes(w)).length >= Math.min(2, words.length);
}

/** The page or its header says: do not show these images elsewhere. */
export const noImages = (html: string, header = ''): boolean => /noimageindex|noimageai|(^|[\s,:])none([\s,]|$)/i.test(`${header} ${[...html.slice(0, 200_000).matchAll(/<meta\s[^<>]{0,600}>/gi)].map((m) => m[0]).filter((t) => /^(robots|googlebot(-image)?)$/i.test(attr(t, 'name'))).map((t) => attr(t, 'content')).join(' ')}`);
const THING = '(?:photos?|photographs?|images?|pictures?|graphics?|materials?|content|photographies?|contenu|text)', TAKE = '(?:cop(?:y|ied|ying)|reproduc\\w+|re-?publish\\w*|re-?use\\w*|used?|display\\w*|distribut\\w+|download\\w*|link\\w*|hot-?link\\w*|reprodui\\w+|copi[eé]\\w*|utilis\\w+)';
const FORBIDS = new RegExp([
  `\\b(?:may|must|can|shall|should) ?not\\b[^.!?]{0,80}\\b${TAKE}\\b[^.!?]{0,120}\\b${THING}\\b`, `\\b${THING}\\b[^.!?]{0,120}\\b(?:may|must|can|shall|should) ?not\\b[^.!?]{0,60}\\b${TAKE}\\b`,
  `\\b${TAKE}\\b[^.!?]{0,100}\\b${THING}\\b[^.!?]{0,120}\\b(?:prohibited|forbidden|not permitted|not allowed|interdite?s?)\\b`, `\\bno (?:part|${THING})\\b[^.!?]{0,120}\\b${TAKE}\\b[^.!?]{0,100}\\b(?:permission|consent|authori[sz]ation)\\b`,
  `\\b${THING}\\b[^.!?]{0,120}\\b(?:without|sans)\\b[^.!?]{0,40}\\b(?:permission|consent|authori[sz]ation|autorisation)\\b[^.!?]{0,60}\\b(?:prohibited|forbidden|interdite?s?)\\b`, `\\b(?:prohibited|forbidden|interdite?s?)\\b[^.!?]{0,100}\\b${TAKE}\\b[^.!?]{0,100}\\b${THING}\\b`, '\\bno hot-?linking\\b', '\\bdo not (?:copy|reproduce|use|re-?use|hot-?link)\\b[^.!?]{0,60}\\b(?:photos?|images?|pictures?)\\b'].join('|'), 'i');
/** The site's own words forbid the use of its pictures. */
export const forbidsPhotos = (text: string): boolean => text.slice(0, 400_000).split(/(?<=[.!?])\s/).some((s) => s.length < 1200 && /photo|image|picture|graphic|material|content|contenu|text|link|no part/i.test(s) && FORBIDS.test(s));

/** Width and height from the first bytes of a JPEG, PNG or WebP; null when they do not say. */
export function sizeOf(b: Uint8Array): { w: number; h: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), s = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b.length > 24 && s(1, 3) === 'PNG') return { w: v.getUint32(16), h: v.getUint32(20) };
  if (b.length > 30 && s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') {
    const k = s(12, 4);
    if (k === 'VP8X') return { w: 1 + (b[24]! | (b[25]! << 8) | (b[26]! << 16)), h: 1 + (b[27]! | (b[28]! << 8) | (b[29]! << 16)) };
    if (k === 'VP8 ') return { w: v.getUint16(26, true) & 0x3fff, h: v.getUint16(28, true) & 0x3fff };
    if (k === 'VP8L') { const n = v.getUint32(21, true); return { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; }
    return null;
  }
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1]!; if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: v.getUint16(i + 7), h: v.getUint16(i + 5) };
    i += 2 + v.getUint16(i + 2);
  }
  return null;
}
const isPhoto = (r: BytesPage): boolean => {
  if (r.status !== 200 || !/^image\/(jpe?g|png|webp|pjpeg)/.test(r.type) || r.length > 8_000_000 || /same-(origin|site)/i.test(r.corp) || noImages('', r.robots)) return false;
  const d = sizeOf(r.body); return d ? d.w >= 300 && d.h >= 200 && d.w / d.h <= 3.2 && d.h / d.w <= 2.4 : r.length === 0 || r.length > 20_000;
};
export interface CheckOptions { agent: string; /** the address of our site: we say who asks */ site: string; /** the page the photos stand on */ page: string; fetchBytes?: (u: string, o: FetchOptions) => Promise<BytesPage>; /** how many are looked at */ probe?: number; pauseMs?: number; until?: number }
/** The photos that the business serves to a page of ours. Every host is asked for its robots.txt first; its first photo is asked
 *  for twice, once as our page would and once as its own page does: a different answer is a no, and a no is kept. */
export async function checkPhotos(list: string[], o: CheckOptions): Promise<string[]> {
  const get = o.fetchBytes ?? guardedBytes, hosts = new Map<string, boolean>(), rules = new Map<string, string | null>(), bad = new Set<string>(), site = `${new URL(o.site).origin}/`; let asked = 0;
  const base = { userAgent: o.agent, accept: 'image/webp,image/png,image/jpeg,*/*;q=0.5', maxBytes: 65_536, timeoutMs: 8000 };
  const robots = async (origin: string): Promise<string | null> => {
    if (!rules.has(origin)) rules.set(origin, await get(`${origin}/robots.txt`, { userAgent: o.agent, accept: 'text/plain', maxBytes: 100_000 }).then((r) => (r.status === 200 ? (/html/.test(r.type) ? '' : new TextDecoder().decode(r.body)) : r.status >= 400 && r.status < 500 && r.status !== 429 ? '' : null), () => null));
    return rules.get(origin)!;
  };
  const may = async (u: URL): Promise<boolean> => { const r = await robots(u.origin); return r !== null && robotsAllows(r, o.agent, u.pathname + u.search); };
  for (const src of list) {
    const u = new URL(src), h = u.hostname;
    if (hosts.get(h) === false) continue;
    if (!(await may(u))) { bad.add(src); if ((rules.get(u.origin) ?? null) === null) hosts.set(h, false); continue; }
    if (asked >= (o.probe ?? 12) && hosts.has(h)) continue;
    if (o.until && Date.now() > o.until) { if (!hosts.has(h)) hosts.set(h, false); continue; }
    if (asked++) await new Promise((ok) => setTimeout(ok, o.pauseMs ?? 200));
    try {
      const r = await get(src, { ...base, referer: site, allow: may });
      if (!hosts.has(h)) {
        const own = await get(src, { ...base, referer: o.page, allow: may }).catch(() => null);
        // a sign in place of the photo, or no answer at all, for a page that is not its own
        if (own && isPhoto(own) && (!isPhoto(r) || (own.length && r.length && own.length !== r.length && Buffer.compare(Buffer.from(own.body.subarray(0, 512)), Buffer.from(r.body.subarray(0, 512))) !== 0))) { hosts.set(h, false); continue; }
        if (isPhoto(r)) hosts.set(h, true);
      }
      if (!isPhoto(r)) bad.add(src);
    } catch { bad.add(src); }
  }
  return list.filter((s) => hosts.get(new URL(s).hostname) === true && !bad.has(s));
}
/** All the photos a small business shows of what it rents, from the pages about it (never its contact or team page). */
export function businessPhotos(pages: Array<{ url: string; html: string }>, images: unknown[]): Photo[] {
  const out: Photo[] = [];
  pages.forEach((p, i) => { const base = new URL(p.url); if (!i) { const s = sharedPhoto(p.html, base); if (s) out.push(s); out.push(...dataPhotos(images, base)); } out.push(...photosIn(p.html, base)); });
  return unique(out).slice(0, MAX_PHOTOS * 2);
}
