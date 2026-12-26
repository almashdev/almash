import { guardedFetch, type FetchOptions, type Page } from './guarded-fetch.ts';
import type { SupplyKind } from './kinds.ts';
import { confirms, factsIn, shut, structured, type Facts } from './site-facts.ts';
import { businessPhotos, checkPhotos, forbidsPhotos, MAX_PHOTOS, noImages, type CheckOptions } from './site-photo.ts';

// What a small business says on its own website: the email address it publishes, whether it asks not to be written to, what
// it offers and its lowest advertised price. No sentence and no logo is kept, because those are the business's own work;
// of its photos only the addresses (site-photo.ts). Its robots.txt is obeyed. Eight pages at most a site: the front page, then contact, prices, rooms or
// fleet, about, rules, photos and terms.
/** Goes up when the reader learns more, so that every site is read again once. The site's database has the same number (supply_reader). */
export const READER = 5;
export interface SiteFacts {
  /** gone: its web address no longer exists; closed: it says that it closed for good; down: no answer today */
  state: 'ok' | 'robots' | 'down' | 'gone' | 'closed' | 'parked' | 'moved';
  email: string | null; emailUrl: string | null;
  /** The business wrote that address there itself, no visitor did (mailboxes): only then may it prove a claim. */
  emailSure: boolean;
  /** The site asks not to receive such messages: never write to it. */
  noSolicit: boolean;
  offers: string[]; price: { cents: number; unit: PriceUnit; url: string } | null; pages: number;
  /** The site itself proves that the business is open and rents this kind of thing. */
  confirms: boolean; facts: Facts;
  /** Its own photos of what it rents, on its own address, and the page they stand on. Empty when it does not want them shown. */
  photos: string[]; photosUrl: string | null; /** Why it has none, for the job's counts. */ photosWhy?: string;
  /** Why a site was down, for the job's counts. */
  why?: string;
}
export type PriceUnit = 'night' | 'hour' | 'day' | 'week' | 'trip';
// no answer from robots.txt, told apart from a site that says no
const CLOSED = 'User-agent: *\nDisallow: /\n# no answer';
export const SITE_READER_AGENT = 'LocalListingsReader/1.0';

/** robots.txt: may this agent read the path? The longest matching rule of our group (else of "*") decides. */
export function robotsAllows(robots: string, agent: string, path: string): boolean {
  const groups: Array<{ agents: string[]; rules: Array<[boolean, string]> }> = []; let open = false;
  for (const raw of robots.slice(0, 100_000).split(/\r?\n/)) {
    const line = raw.slice(0, 2000).split('#')[0]!, c = line.indexOf(':'), k = line.slice(0, Math.max(0, c)).trim().toLowerCase(), v = line.slice(c + 1).trim();
    if (c < 1 || (k !== 'user-agent' && k !== 'allow' && k !== 'disallow')) continue;
    if (k === 'user-agent') { if (!open) groups.push({ agents: [], rules: [] }); groups.at(-1)!.agents.push(v.toLowerCase()); open = true; continue; }
    open = false;
    if (groups.length && v) groups.at(-1)!.rules.push([k === 'allow', v]);
  }
  const me = agent.toLowerCase().split('/')[0]!;
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && a && me.includes(a)));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  let best: [boolean, number] = [true, -1];
  for (const [ok, pat] of rules) {
    // the pattern as pieces between stars, matched in order (no regular expression is built from a stranger's file)
    const end = pat.endsWith('$'), parts = (end ? pat.slice(0, -1) : pat).split('*'); let at = 0, hit = path.startsWith(parts[0]!);
    if (hit) { at = parts[0]!.length; for (const p of parts.slice(1)) { const i = path.indexOf(p, at); if (i < 0) { hit = false; break; } at = i + p.length; } }
    if (hit && end && at !== path.length && !(parts.length > 1 && path.endsWith(parts.at(-1)!))) hit = false;
    if (hit && (pat.length > best[1] || (pat.length === best[1] && ok))) best = [ok, pat.length];
  }
  return best[0];
}

const ENT: Record<string, string> = { amp: '&', nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ocirc: 'ô', ccedil: 'ç', commat: '@', period: '.' };
const unent = (s: string) => s.replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|([a-z]{2,8}));/gi, (all, d, x, n) => { const c = d ? Number(d) : x ? parseInt(x, 16) : 0; return c ? (c <= 0x10ffff ? String.fromCodePoint(c) : ' ') : ENT[String(n).toLowerCase()] ?? all; });
/** The page without its scripts, styles and comments. One pass: a hostile page cannot make it slow. An unclosed block ends the page. */
export function stripBlocks(html: string): string {
  const low = html.toLowerCase(); let out = '', at = 0;
  const start = /<!--|<(script|style|noscript|svg|template)(?=[\s>/])/g;
  for (let m = start.exec(low); m; m = start.exec(low)) {
    out += html.slice(at, m.index) + ' ';
    const close = m[1] ? low.indexOf(`</${m[1]}`, start.lastIndex) : low.indexOf('-->', start.lastIndex);
    if (close < 0) return out;
    const end = m[1] ? low.indexOf('>', close) : close + 2;
    if (end < 0) return out;
    at = start.lastIndex = end + 1;
  }
  return out + html.slice(at);
}
/** A page's visible words on one line. */
export function pageText(html: string): string {
  return unent(stripBlocks(html).replace(/<[^<>]{0,3000}>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/** Mail and internet providers of the people we read about. The claim rules have the same list (app.biz_claim_shared in sql/claim.sql.tmpl; a test compares them). */
export const MAIL_PROVIDERS = String.raw`gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|icloud|me|mac|aol|protonmail|proton|bell|sympatico|rogers|shaw|telus|telusplanet|cogeco|videotron|eastlink|sasktel|mts|mymts|xplornet|xplore|tbaytel|vianet|persona|nfld|nl\.rogers|pei\.sympatico|ns\.sympatico|globetrotter|oricom|northwestel|bellnet|bellaliant|execulink|ontera|sogetel|cgocable|kos|nexicom|wightman|hurontel|bmts|tnt21|gbtel|muskoka|citywest|uniserve|island`;
const FREE_MAIL = new RegExp(String.raw`^(${MAIL_PROVIDERS})(\.net)?\.(com|ca|net|org|qc\.ca|on\.ca)$`, 'i');
const BAD_LOCAL = /^(no-?reply|do-?not-?reply|donotreply|privacy|abuse|postmaster|webmaster|hostmaster|careers?|jobs?|hr|emplois?|press|media|legal|dmca|billing|accounts?payable|accounting|unsubscribe|example|your-?name|your-?email|email|name|user|username|john\.?doe|test|sentry|wix|domain)$/i;
const BAD_DOMAIN = /(^|\.)(example|sentry|wixpress|sentry-next|godaddy|domain|yourdomain|mysite|email|squarespace|wordpress|shopify|cloudflare|w3|schema|googleapis|gstatic|png|jpg)\.|\.(png|jpe?g|gif|webp|svg|css|js)$/i;
const GOOD_LOCAL = /^(info|information|contact|hello|bonjour|reservations?|booking|bookings|book|reserve|stay|office|bureau|sales|charters?|rentals?|location|frontdesk|reception|dispatch|limo|admin|inquir\w+|enquir\w+|accueil|auberge|motel|hotel|resort|lodge|cottages?)/i;
const siteOf = (h: string) => { const p = h.toLowerCase().replace(/^www\./, '').split('.'); return p.slice(/^(qc|on|bc|ab|mb|sk|ns|nb|pe|nf|nl|yk|nt|nu|co|com|gc)$/.test(p.at(-2) ?? '') && p.length > 2 ? -3 : -2).join('.'); };

const plain = (h: string) => h.toLowerCase().replace(/^www\./, '');
const credited = (before: string): boolean => /\b(web ?site|site|design\w*|develop\w*|powered|built|created|hosted|hosting|maintained|photos?|photography|theme|conception|r[eé]alis\w+)\b[^.!?]{0,40}$/i.test(before);
/** The address the business publishes for itself: on its own domain, or a personal mailbox service. A web designer's or a
 * partner's address on the page is on another domain and is never taken. */
export function publishedEmail(html: string, text: string, host: string): string | null {
  const found = new Set<string>();
  // a personal mailbox counts only as a link to write to, or right after words such as "email" or "contact"; never after "website by"
  const live = stripBlocks(html);
  for (const m of live.matchAll(/mailto:([^"'?\s<>]{5,120})/gi)) { let a = m[1]!; try { a = decodeURIComponent(a); } catch { /* as written */ } a = unent(a); if (!credited(pageText(live.slice(Math.max(0, m.index - 200), m.index).replace(/<[^<>]*$/, '')))) found.add(a); }
  for (const m of text.matchAll(/(?<![\p{L}\p{N}._%+-])[a-z0-9][a-z0-9._%+-]{0,60}@[a-z0-9-]{1,60}(?:\.[a-z0-9-]{2,30}){1,3}/giu)) {
    const before = text.slice(Math.max(0, m.index - 60), m.index);
    if (!credited(before) && (siteOf(m[0].split('@')[1]!) === siteOf(host) || /e-?mail|courriel|contact|write|[eé]cri|reach|reserv|r[eé]serv|book|info|call|phone|t[eé]l/i.test(before))) found.add(m[0]);
  }
  const ok = [...found].map((e) => e.toLowerCase().replace(/^[.\-_]+|[.\-_,;:]+$/g, '')).filter((e) => {
    const m = /^([a-z0-9._%+-]{1,64})@([a-z0-9.-]{3,100}\.[a-z]{2,12})$/.exec(e);
    return !!m && !BAD_LOCAL.test(m[1]!) && !BAD_DOMAIN.test(m[2]!) && !/^[0-9a-f]{20,}$/.test(m[1]!) && (siteOf(m[2]!) === siteOf(host) || FREE_MAIL.test(m[2]!));
  });
  const score = (e: string) => (siteOf(e.split('@')[1]!) === siteOf(host) ? 2 : 0) + (GOOD_LOCAL.test(e) ? 1 : 0);
  return ok.sort((a, b) => score(b) - score(a))[0] ?? null;
}

// Visitors write on websites too: comments, a guest book, reviews. Software turns the addresses in them into links, so a link alone
// says nothing. A page with any sign of visitors' words never makes an address sure.
const VISITOR_TAG = /comment|guest[-_ ]?book|livre[-_]?d[-_]?or|respond\b|repl(?:y|ies)|review|testimonial|t[eé]moignage|\bugc\b|\bavis\b|forum|\bbbp|phpbb|shout-?box|discuss|visitor[-_]?(?:post|message|book)/i;
const VISITOR_WORDS = /\bguest ?books?\b|livre d['\u2019]or|\b(?:leave|post|add|write|submit) (?:a |your |us a )?(?:comment|reply|review)|\b\d{1,5} (?:comments?|repl(?:y|ies)|responses?|commentaires?|r[eé]ponses?)\b|\bcomments? ?\(\d|\b(?:laisse[rz]|ajoute[rz]|[eé]cri(?:re|vez)|publie[rz]) (?:un|votre) (?:commentaire|avis)|\breply to\b|\bposted (?:by|on)\b|\bpubli[eé] (?:par|le)\b|(?<!\p{L})(?:says|said|wrote|dit|a [eé]crit) ?:/iu;
const VISITOR_CODE = /disqus|fb-comments|plugins\/comments|hyvor|commento|utteranc|giscus|intensedebate|cusdis|remark42/i;
const OWN_WORDS = /\s(?:name|placeholder|content|value|alt|title|src|srcset|style|href|aria-label)\s?=\s?(?:"[^"]*"|'[^']*')/gi;
/** Has this page a place where visitors write, or their words? In doubt: yes. */
export function visitorsWrite(html: string, text: string, url: string): boolean {
  if (VISITOR_WORDS.test(text) || VISITOR_CODE.test(html)) return true;
  try { if (VISITOR_TAG.test(new URL(url).pathname)) return true; } catch { return true; }
  const live = stripBlocks(html), at = live.toLowerCase().indexOf('<body'), body = at < 0 ? live : live.slice(at);
  for (const m of body.matchAll(/<[a-z][^<>]{0,3000}>/gi)) if (VISITOR_TAG.test(m[0].replace(OWN_WORDS, ' '))) return true;
  return false;
}
const ADDRESS = /(?<![\p{L}\p{N}._%+-])[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9-]{1,60}(?:\.[a-z0-9-]{2,30}){1,4}/giu;
const addresses = (s: string): string[] => [...s.matchAll(ADDRESS)].map((m) => m[0].toLowerCase().replace(/[.\-_]+$/, '')).filter((e) => !BAD_DOMAIN.test(e.split('@')[1]!));
const linked = (html: string): string[] => [...html.matchAll(/mailto:([^"'?\s<>]{5,300})/gi)].flatMap((m) => { let a = m[1]!; try { a = decodeURIComponent(a); } catch { /* as written */ } return addresses(a); });
/** The address a business gives in its own data for machines. Never one of a review, a comment or a person in it. */
function declared(html: string): string[] {
  const out: string[] = [], low = html.toLowerCase(); let seen = 0;
  const visit = (v: unknown, depth: number): void => {
    if (depth > 5 || ++seen > 500 || !v || typeof v !== 'object') return;
    if (Array.isArray(v)) { for (const x of v) visit(x, depth + 1); return; }
    const o = v as Record<string, unknown>, type = String(Array.isArray(o['@type']) ? o['@type'].join(' ') : o['@type'] ?? '');
    if (/Person|Comment|Review|Rating|Posting|Article|Message|Question|Answer|Event/i.test(type)) return;
    if (type) for (const e of [o.email].flat()) if (typeof e === 'string') out.push(...addresses(e.slice(0, 300)));
    for (const k of ['@graph', 'mainEntity', 'about', 'publisher', 'provider', 'department', 'location', 'contactPoint']) visit(o[k], depth + 1);
  };
  for (let at = low.indexOf('application/ld+json'), n = 0; at >= 0 && n < 12; n++) {
    const open = low.indexOf('>', at), close = open < 0 ? -1 : low.indexOf('</script', open);
    if (close < 0) break;
    if (close - open < 200_000) try { visit(JSON.parse(html.slice(open + 1, close).trim()), 0); } catch { /* not valid: skipped */ }
    at = low.indexOf('application/ld+json', close);
  }
  return out;
}
/** The words inside the foot and the address blocks of a page. */
function contactBlocks(live: string): string {
  const low = live.toLowerCase(); let out = '';
  for (const t of ['footer', 'address']) for (let at = low.indexOf(`<${t}`), n = 0; at >= 0 && n < 20; n++) { const end = low.indexOf(`</${t}`, at); if (end < 0) break; out += ` ${pageText(live.slice(at, end))}`; at = low.indexOf(`<${t}`, end); }
  return out;
}
// a mailbox for the desk of a business, as a whole word: info@ and bookings2@, never bookkeeper@ or officer@
const DESK = /^(info|information|contact|contactus|hello|bonjour|reservations?|bookings?|reserve|stay|office|bureau|frontdesk|reception|inquir(?:y|ies)|enquir(?:y|ies)|accueil|rentals?|location)(?![a-z])/i;
/** Reads the pages of one website, one by one, for the address it publishes. `sure`: it stands in the business's own data for machines, or
 * on a page where no visitor writes as a link or in the foot or an address block, and it is the only address on all of them. When the first
 * page is the front page of the website, other addresses may stand beside it if it is the desk (info@) of exactly this website's domain:
 * nobody but the owner of the domain has that mailbox. On a page or a subdomain of somebody else's website it is theirs, so never sure. */
export function mailboxes(host: string): { page: (html: string, text: string, url: string) => void; found: () => { email: string | null; url: string | null; sure: boolean } } {
  const all = new Set<string>(), own = new Set<string>(); let email: string | null = null, at: string | null = null, whole: boolean | null = null;
  return {
    page: (html, text, url) => {
      whole ??= atRoot(new URL(url));
      if (!email && (email = publishedEmail(html, text, host))) at = url.slice(0, 300);
      const live = stripBlocks(html), links = linked(unent(live)), data = declared(html);
      for (const e of [...links, ...addresses(text), ...data]) if (all.size < 50) all.add(e);
      for (const e of data) own.add(e);
      const here = [...links, ...addresses(contactBlocks(live))];
      if (here.some((e) => !own.has(e)) && !visitorsWrite(html, text, url)) for (const e of here) own.add(e);
    },
    found: () => ({ email, url: at, sure: !!email && own.has(email) && (all.size === 1 || (whole === true && DESK.test(email) && email.split('@')[1] === plain(host))) })
  };
}
const NO_SOLICIT = /\bno (?:unsolicited|soliciting|solicitations?|solicitors?|spam|sales (?:calls|e-?mails?)|marketing (?:e-?mails?|calls)|commercial (?:e-?mails?|messages?|electronic))|\bunsolicited (?:commercial |marketing |electronic |bulk |sales )*(?:e-?mails?|messages?|offers?|communications?|solicitations?|inquiries)|\b(?:do not|don'?t|please refrain from|must not)\b.{0,50}\b(?:solicit\w*|marketing (?:e-?mails?|messages?)|commercial (?:electronic )?(?:e-?mails?|messages?)|promotional (?:e-?mails?|messages?))|(?:aucune?|pas de|sans) (?:sollicitations?|publicit[ée]s? non|courriels? (?:commercia\w+|publicitaires?|non sollicit\w+))|courriels? non sollicit/i;
export const asksNoMail = (text: string): boolean => NO_SOLICIT.test(text);

// each fact the reader can name, by the kind of business: the brand owns the words shown for each key
const OFFERS: Record<Exclude<SupplyKind, 'car' | 'jet_ski'>, Array<[string, RegExp]>> = {
  stay: [['wifi', /\bwi-?fi\b|wireless internet|internet sans fil/i], ['pool', /\b(swimming|indoor|outdoor|heated|saltwater) pools?\b|\bpool\b(?! table)|\bpiscine/i], ['hot_tub', /hot ?tub|jacuzzi|whirlpool|bain tourbillon|\bspa ext[eé]rieur/i],
    ['kitchen', /\b(full|equipped|kitchenette|private|fully[- ]equipped|own) kitchens?\b|kitchenettes?|cuisinette|cuisine (compl[eè]te|[eé]quip[eé]e)/i], ['parking', /free (on-?site )?parking|parking included|stationnement gratuit|on-?site parking/i], ['breakfast', /breakfast (is )?(included|provided|served)|(continental|hot|full|homemade|complimentary|free) breakfast|petit-?d[eé]jeuner|d[eé]jeuner (inclus|compris)/i],
    ['pets', /pet[- ]friendly|pets? (are )?(welcome|allowed)|dog[- ]friendly|animaux (accept[eé]s|bienvenus|admis)/i], ['waterfront', /\b(waterfront|lakefront|lakeside|oceanfront|beachfront|riverfront|lakeshore|bord de (l'eau|la mer|lac|rivi[eè]re)|bord du (lac|fleuve))\b/i], ['beach', /\b(private|sandy) beach\b|plage priv[eé]e/i], ['air_conditioning', /air[- ]condition(ing|ed)|climatis[eé]/i],
    ['fireplace', /fireplaces?|wood ?stove|foyer (au bois|au gaz)|po[eê]le [aà] bois/i], ['bbq', /\bbbqs?\b|barbecues?/i], ['sauna', /\bsaunas?\b/i], ['restaurant', /\b(on-?site|our|licensed) (restaurant|dining)|salle [aà] manger|notre restaurant/i], ['ev_charging', /\bev charg|electric vehicle charg|tesla charg|bornes? (de recharge|[eé]lectrique)/i], ['boat_dock', /\b(boat launch|docking|boat dock|private dock)\b|quai priv[eé]/i], ['fishing', /\bfishing\b|\bp[eê]che\b/i], ['snowmobiling', /snowmobil|motoneige/i], ['skiing', /\bski(ing)?[- ](in|out|hill|resort|trails?)|cross[- ]country ski|ski alpin|pistes? de ski/i], ['accessible', /wheelchair[- ]accessible|accessible rooms?|fauteuil roulant/i]],
  boat: [['pontoon', /pontoons?|ponton/i], ['jet_ski', /jet[- ]?skis?|sea-?doos?|motomarines?|waverunners?/i], ['fishing_boat', /fishing boats?|aluminum boats?|chaloupes?/i], ['speedboat', /\b(ski|speed|bow ?rider|wake|surf|power) ?boats?\b|bowriders?/i], ['yacht', /\byachts?\b/i], ['sailboat', /\bsail(ing|boats?)\b|\bvoiliers?\b/i], ['houseboat', /houseboats?|bateaux?[- ]maisons?/i],
    ['kayak', /\bkayaks?\b/i], ['canoe', /\bcanoes?\b|\bcanots?\b/i], ['paddleboard', /paddle ?boards?|\bsups?\b|planches? [aà] (pagaie|rame)/i], ['tubing', /\btubing\b|water ?ski|wake ?(board|surf)/i], ['captain', /\b(with|includes?|licensed|experienced|our) (a )?captains?\b|capitaine/i], ['guided_tour', /guided (tours?|trips?)|tours? guid[eé]s?|excursions? guid[eé]es?/i], ['fishing_trip', /fishing (charters?|trips?|guides?)|excursions? de p[eê]che/i], ['sunset_cruise', /sunset (cruise|tour)s?|coucher de soleil/i], ['whale_watching', /whale[- ]?watch|observation (des|de) baleines/i], ['rafting', /\braft(ing|s)\b/i], ['life_jackets', /life ?jackets?|\bpfds?\b|gilets? de sauvetage/i], ['delivery', /we deliver|delivery (is )?available|livraison/i]],
  chauffeur: [['sedan', /\bsedans?\b|berline/i], ['suv', /\bsuvs?\b|\bvus\b|escalade|suburban|navigator/i], ['stretch', /stretch|super ?stretch|limousines? allong/i], ['sprinter', /sprinters?|passenger vans?|minibus|mini ?bus|fourgonnette/i], ['party_bus', /party bus(es)?|limo bus/i], ['coach', /\b(motor ?coach(es)?|charter bus(es)?|autocars?)\b/i],
    ['airport', /airport|a[eé]roport|pearson|\byyz\b|\byvr\b|\byul\b/i], ['wedding', /weddings?|mariages?/i], ['corporate', /corporate|business travel|roadshow|entreprises?/i], ['prom', /\bproms?\b|graduation|bal de finissants/i], ['wine_tour', /wine tours?|winer(y|ies)|vignobles?|route des vins/i], ['hourly', /hourly|by the hour|[aà] l'heure/i], ['round_the_clock', /24 ?\/ ?7|24 hours/i], ['child_seats', /child seats?|car seats?|si[eè]ges? (d'enfant|pour enfant)/i]]
};
export const OFFER_KEYS: Record<'stay' | 'boat' | 'chauffeur', string[]> = { stay: OFFERS.stay.map((x) => x[0]), boat: OFFERS.boat.map((x) => x[0]), chauffeur: OFFERS.chauffeur.map((x) => x[0]) };
const group = (k: SupplyKind) => (k === 'jet_ski' ? 'boat' : k === 'car' ? 'chauffeur' : k);
export const offersIn = (text: string, kind: SupplyKind): string[] => OFFERS[group(kind)].filter(([, re]) => re.test(text)).map(([k]) => k);

const UNIT: Array<[RegExp, PriceUnit]> = [[/^(nights?|nightly|nuits?|nuit[eé]e)$/i, 'night'], [/^(hours?|hourly|hr|heures?|h)$/i, 'hour'], [/^(days?|daily|jours?|journ[eé]e)$/i, 'day'], [/^(weeks?|weekly|semaines?)$/i, 'week']];
const SANE: Record<string, Partial<Record<PriceUnit, [number, number]>>> = { stay: { night: [45, 2500], week: [300, 15000] }, boat: { hour: [15, 1500], day: [30, 6000] }, chauffeur: { hour: [45, 600] } };
const NOT_BASE = /pets?|dogs?|animal|chien|extra|additional|suppl|each|per (person|guest|adult|child)|\/ ?person|par personne|p\.?p\.?\b|cleaning|m[eé]nage|deposit|d[eé]p[oô]t|cot|rollaway|parking|stationnement|fee|frais|tax|save|off\b|rabais|fuel|gas|essence|firewood|discount|children|kids|minimum charge|late|wait/i;
// the words beside a price, inside its own sentence
const around = (t: string, from: number, to: number) => `${t.slice(Math.max(0, from - 30), from).split(/[.!?;|](?:\s|$)/).at(-1)} ${t.slice(to, to + 18).split(/[.!?;|](?:\s|$)/)[0]}`;
/** The lowest price the page states per night, hour, day or week. Prices beside a pet, person or cleaning fee do not count. */
export function lowestPrice(text: string, kind: SupplyKind): { cents: number; unit: PriceUnit } | null {
  const sane = SANE[group(kind)]!, best: Partial<Record<PriceUnit, number>> = {};
  const re = /(?:\$\s?(\d{1,3}(?:[, ]\d{3})|\d{2,5})(?:\.\d{2})?|(\d{2,4})(?:,\d{2})?\s?\$)(?:\s?(?:cad|cdn|\+ ?(?:tax|hst|gst|tx)|plus tax))?\s?(?:\/|-|per|an?|par|la|each)?\s?(nights?|nightly|nuits?|nuit[eé]e|hours?|hourly|hr|heures?|h|days?|daily|jours?|journ[eé]e|weeks?|weekly|semaines?)\b/gi;
  for (const m of text.matchAll(re)) {
    const n = Number((m[1] ?? m[2])!.replace(/[, ]/g, '')), unit = UNIT.find(([u]) => u.test(m[3]!))?.[1];
    const range = unit && sane[unit];
    if (!range || n < range[0] || n > range[1] || NOT_BASE.test(around(text, m.index, m.index + m[0].length))) continue;
    if (!(best[unit]! <= n)) best[unit] = n;
  }
  for (const unit of ['night', 'hour', 'day', 'week'] as const) if (best[unit]) return { cents: best[unit]! * 100, unit };
  return null;
}
const STAY_TABLE = /\b(rates?|tarifs?|prices?|pricing)\b/i, NIGHTLY = /\b(per night|nightly|a night|\/ ?night|par nuit(?:[eé]e)?|night)\b/i;
/** The lowest amount on a stay's own price page, when the page talks of nights and shows at least two such amounts. */
export function tablePrice(url: string, text: string): { cents: number; unit: PriceUnit } | null {
  if (!STAY_TABLE.test(decodeURI(new URL(url).pathname).replace(/[-_/.]/g, ' ')) || !NIGHTLY.test(text)) return null;
  const all: number[] = [];
  for (const m of text.matchAll(/\$\s?(\d{2,4})(?:\.\d{2})?(?![\d,])|(?<![\d.,])(\d{2,4})(?:,\d{2})?\s?\$/g)) {
    const n = Number(m[1] ?? m[2]), near = around(text, m.index, m.index + m[0].length);
    if (n >= 60 && n <= 1500 && !NOT_BASE.test(near) && !/week|month|season|semaine|mois|saison|hour|heure|person|group|event|wedding|mariage|gift|cadeau/i.test(near)) all.push(n);
  }
  return new Set(all).size >= 2 ? { cents: Math.min(...all) * 100, unit: 'night' } : null;
}
/** "Full day $450" and "1 hour: $120" on a boat company's page. */
export function dayPrice(text: string): { cents: number; unit: PriceUnit } | null {
  const best: Partial<Record<'hour' | 'day', number>> = {};
  for (const m of text.matchAll(/\b(full[- ]day|all day|(?:7|8|9|10)[- ]hours?|1[- ]hour|one hour|journ[eé]e compl[eè]te|1 heure)\b(?: rental)?[^$\d.!?]{0,20}\$\s?(\d{1,2},\d{3}|\d{2,4})\b/gi)) {
    const unit = /^(1[- ]hour|one|1 heure)/i.test(m[1]!) ? 'hour' : 'day', n = Number(m[2]!.replace(',', '')), [lo, hi] = SANE.boat![unit]!;
    if (n >= lo && n <= hi && !NOT_BASE.test(m[0]) && !NOT_BASE.test(around(text, m.index, m.index + m[0].length)) && !(best[unit]! <= n)) best[unit] = n;
  }
  const unit = best.hour ? 'hour' : best.day ? 'day' : null;
  return unit ? { cents: best[unit]! * 100, unit } : null;
}
const PARKED = /(this|the) domain (name )?(is|may be) (for sale|available)|buy this domain|domain (is )?parked|parked (free|domain)|website coming soon|account (has been )?suspended|site (is )?(currently )?unavailable|ce domaine est [aà] vendre|hugedomains|sedo domain/i;
const LINK = /<a\s[^<>]{0,800}?href\s?=\s?["']([^"'#<>]{1,300})["'][^<>]{0,800}>((?:[^<]|<(?!\/?a\b)){0,300})<\/a/gi;
const CONTACT = /contact|nous[- ]?joindre|joindre|get[- ]in[- ]touch|coordonn/i, PRICES = /\brates?\b|pricing|prices|tarifs?|prix|rentals?\b|location|fleet|flotte|rooms?\b|chambres?/i,
  THINGS = /fleet|flotte|boats?\b|bateaux?|rooms?\b|suites?\b|cottages?\b|cabins?\b|chalets?\b|chambres?|accommodations?|vehicles?|h[eé]bergement|tours?\b|charters?/i, ABOUT = /about|our[- ]story|history|[aà][- ]propos|histoire/i, RULES = /polic(y|ies)|faq|terms|information|check-?in|politiques?|r[eè]glements?/i, GALLERY = /galler(y|ies)|photos?\b|galeries?|pictures/i;

/** A short, public word for why a site gave no answer. */
export function whyDown(e: unknown): string {
  const code = String((e as { code?: unknown })?.code ?? ''), m = String((e as Error)?.message ?? '');
  return code === 'ENOTFOUND' ? 'no_name' : /too slow/.test(m) || code === 'ETIMEDOUT' ? 'too_slow' : /CERT|SSL|TLS|ALTNAME|SELF_SIGNED|UNABLE_TO/.test(code) ? 'certificate' : /ECONNREFUSED|ECONNRESET|EHOSTUNREACH|EAI_AGAIN/.test(code) ? 'no_connection' : /refused/.test(m) ? 'refused' : 'other';
}

/** Is this the front page of the website, not a page inside it? */
const atRoot = (u: URL): boolean => u.pathname.replace(/index\.\w{3,5}$/, '').length < 2;
/** The part of a page before its body: it names the picture of that page. */
const ownHead = (html: string): string => { const i = html.toLowerCase().indexOf('<body'); return i < 0 ? '' : html.slice(0, i); };
/** Reads up to eight pages of the business's own site. `site` is our own address: with it, the photos are checked as our page would load them. `fetchPage` is injected so tests need no network. */
export async function readSite(url: string, kind: SupplyKind, o: { agent?: string; fetchPage?: (u: string, o: FetchOptions) => Promise<Page>; pauseMs?: number; site?: string; /** other businesses have a page on the same website (a booking portal, a chain) */ shared?: boolean; fetchBytes?: CheckOptions['fetchBytes'] } = {}): Promise<SiteFacts> {
  const agent = o.agent ?? SITE_READER_AGENT, get = o.fetchPage ?? guardedFetch;
  const out: SiteFacts = { state: 'down', email: null, emailUrl: null, emailSure: false, noSolicit: false, offers: [], price: null, pages: 0, confirms: false, facts: {}, photos: [], photosUrl: null };
  // every request, each redirect included, first asks the robots.txt of the site it goes to. No answer means: do not read.
  const rules = new Map<string, Promise<string>>(), lost = new Map<string, unknown>();
  const robotsOf = (origin: string): Promise<string> => {
    const seen = rules.get(origin); if (seen) return seen;
    const read = get(`${origin}/robots.txt`, { userAgent: agent, maxBytes: 100_000, accept: 'text/plain', anyType: true })
      .then((r) => (r.status === 200 ? (/^\s*</.test(r.body) ? '' : r.body) : r.status >= 400 && r.status < 500 && r.status !== 429 ? '' : CLOSED), (e: unknown) => { lost.set(origin, e); return CLOSED; });
    rules.set(origin, read); return read;
  };
  let refused = false;
  const allow = async (u: URL): Promise<boolean> => { const ok = robotsAllows(await robotsOf(u.origin), agent, u.pathname + u.search); if (!ok && (await robotsOf(u.origin)) !== CLOSED) refused = true; return ok; };
  const read = async (u: string): Promise<Page> => { if (!(await allow(new URL(u)))) throw new Error('refused: robots.txt'); return get(u, { userAgent: agent, allow }); };
  // the map often has an old form of the address: the same name with or without www, and with https, is the same site
  const reach = async (u: string): Promise<Page> => {
    const x = new URL(u), other = x.hostname.startsWith('www.') ? x.hostname.slice(4) : `www.${x.hostname}`; let err: unknown = new Error('no answer');
    for (const t of [...new Set([u, `https://${x.hostname}${x.pathname}${x.search}`, `https://${other}${x.pathname}${x.search}`, `http://${other}${x.pathname}${x.search}`])]) {
      try {
        const o = new URL(t).origin; if ((await robotsOf(o)) === CLOSED) throw lost.get(o) ?? new Error('no robots.txt answer');
        return await read(t);
      } catch (e) { if (refused) throw e; if (whyDown(err) !== 'too_slow') err = e; }
    }
    throw err;
  };
  let front: Page, home: URL; const first = new URL(url);
  try { front = await reach(url); home = new URL(front.url); } catch (e) {
    if (refused) return { ...out, state: 'robots' };
    const why = whyDown(e); return { ...out, state: why === 'no_name' ? 'gone' : 'down', why };
  }
  // the address now shows another company (a booking site, a new owner of the name): nothing there is this business's word
  if (siteOf(home.hostname) !== siteOf(first.hostname)) return { ...out, state: 'moved' };
  if (front.status !== 200 || !front.body) return front.status === 401 || front.status === 403 || front.status === 429 ? { ...out, state: 'robots' } : { ...out, why: front.status === 200 ? 'empty' : `status_${front.status}` };
  const text = pageText(front.body);
  if (PARKED.test(text.slice(0, 3000)) && text.length < 6000) return { ...out, state: 'parked', pages: 1 };
  const pages: Array<{ url: string; html: string; text: string; robots?: string; things?: boolean }> = [{ url: front.url, html: front.body, text, robots: front.robots, things: true }];
  const links = [...stripBlocks(front.body).matchAll(LINK)].slice(0, 400);
  const pick = async (re: RegExp): Promise<string | null> => {
    for (const m of links) {
      if (!re.test(m[1]!) && !re.test(pageText(m[2]!))) continue;
      try { const u = new URL(unent(m[1]!), home); u.hash = '';
        // a menu often has the old form of its own address: http, or with or without www
        if (u.origin !== home.origin && !u.port && !home.port && plain(u.hostname) === plain(home.hostname)) { u.protocol = home.protocol; u.hostname = home.hostname; }
        if (u.origin === home.origin && !/\.(pdf|jpe?g|png|docx?)$/i.test(u.pathname) && !pages.some((p) => p.url === u.href) && (await allow(u))) return u.href; } catch { /* not an address */ }
    }
    return null;
  };
  for (const re of o.shared ? [] : [CONTACT, PRICES, THINGS, ABOUT, RULES, GALLERY]) {
    // no link to it in the menu we can read: the address nearly every small website gives that page
    const next = await pick(re) ?? (re === CONTACT && atRoot(home) && !publishedEmail(front.body, text, home.hostname) && (await allow(new URL('/contact', home))) ? new URL('/contact', home).href : null);
    if (!next) continue;
    await new Promise((ok) => setTimeout(ok, o.pauseMs ?? 500));
    try { const p = await read(next); if (p.status === 200 && p.body && new URL(p.url).origin === home.origin) pages.push({ url: p.url, html: p.body, text: pageText(p.body), robots: p.robots, things: re === PRICES || re === THINGS || re === GALLERY }); } catch { /* the front page is enough */ }
  }
  // on a website that several businesses share, only the page of this one is read, and only what that page says of it: never the portal's
  // email, its lowest price or the photos of its other places. Its front page says nothing about any one of them.
  if (o.shared && atRoot(home)) return { ...out, state: 'ok', pages: 1 };
  const all = pages.map((p) => p.text).join(' \n ');
  if (!o.shared) { const m = mailboxes(home.hostname); for (const p of pages) m.page(p.html, p.text, p.url); const f = m.found(); out.email = f.email; out.emailUrl = f.url; out.emailSure = f.sure; }
  const told = pages.map((p) => structured(p.html, kind)), g = group(kind);
  if (!o.shared) for (const p of pages) { const f = lowestPrice(p.text, kind) ?? (g === 'stay' ? tablePrice(p.url, p.text) : g === 'boat' ? dayPrice(p.text) : null); if (f && (!out.price || (f.unit === out.price.unit && f.cents < out.price.cents))) out.price = { ...f, url: p.url.slice(0, 300) }; }
  if (!out.price) { const i = told.findIndex((t) => t.price !== null); if (i >= 0) out.price = { cents: told[i]!.price! * 100, unit: 'night', url: pages[i]!.url.slice(0, 300) }; }
  const facts = Object.assign(factsIn(all, kind), ...told.map((t) => t.facts)) as Facts;
  if (shut(pages[0]!.text)) return { ...out, state: 'closed', pages: pages.length };
  if (o.site) {
    // its terms are read before any photo is taken up
    const terms = await pick(/\b(terms|conditions|legal|copyright|mentions)\b/i); let words = '';
    if (terms) try { await new Promise((ok) => setTimeout(ok, o.pauseMs ?? 500)); words = pageText((await read(terms)).body); } catch { /* none to read */ }
    const shown = pages.filter((p) => p.things && !noImages(p.html, p.robots)), found = forbidsPhotos(words) || pages.some((p) => forbidsPhotos(p.text)) ? null : businessPhotos(o.shared ? shown.map((p) => ({ url: p.url, html: ownHead(p.html) })) : shown, told.flatMap((t) => t.images));
    const good = found?.length ? await checkPhotos(found.map((p) => p.src), { agent, site: o.site, page: home.href, pauseMs: o.pauseMs ?? 200, ...(o.fetchBytes ? { fetchBytes: o.fetchBytes } : {}) }) : [];
    out.photos = good.slice(0, MAX_PHOTOS); out.photosUrl = good.length ? (shown.find((p) => p.html.includes(new URL(good[0]!).pathname.split('/').at(-1)!)) ?? shown[0]!).url.slice(0, 300) : null;
    if (!good.length) out.photosWhy = found === null ? 'terms' : !shown.length ? 'tag' : !found.length ? 'none' : 'refused';
  }
  return { ...out, state: 'ok', noSolicit: asksNoMail(all), offers: offersIn(`${all} \n ${told.map((t) => t.words).join('. ')}`, kind), pages: pages.length, confirms: confirms(all, kind), facts };
}
