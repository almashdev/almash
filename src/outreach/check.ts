// Does a business show this address on its own page, and does the page ask not to be written to (REQ-162)? The law on business email
// lets us write to a published address only when both are true. Pure: no network here (server.ts reads the page).
import { asksNoMail } from '../supply/site-read.ts';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', commat: '@', period: '.' };
const decode = (s: string) => s.replace(/&#(\d{1,6});/g, (_, n: string) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
  .replace(/&#x([0-9a-f]{1,5});/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m);
/** Cloudflare's "email protected" marks: the visitor sees the address, so it is published. */
function cfMail(hex: string): string {
  const k = parseInt(hex.slice(0, 2), 16);
  let out = '';
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ k);
  return out;
}
const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const MAIL = '(?:e-?mails?|messages?|pitches|submissions?|articles?|offers?|calls?|letters?)';
const SELL = '(?:unsolicited|solicit\\w*|marketing|promotion\\w*|commercial|sales|advertis\\w*|spam|guest posts?|contributed (?:articles?|content)|press releases?)';
const REFUSES: RegExp[] = [
  /\bno (?:unsolicited|solicit\w*|cold|spam|marketing|promotional|sales|commercial)\b[^.]{0,80}/i,
  new RegExp(`\\b(?:do(?:es)? not|don['’]t|doesn['’]t|will not|won['’]t|cannot|can['’]t|not to|never) (?:\\w+ ){0,3}?(?:send|e-?mail|contact|solicit|accept|want|receive|respond|reply|use|take|publish)\\b[^.]{0,60}\\b${SELL}\\b[^.]{0,40}`, 'i'),
  new RegExp(`\\bunsolicited ${MAIL}\\b[^.]{0,40}\\b(?:not|deleted|ignored|refused)\\b[^.]{0,40}`, 'i'),
  new RegExp(`\\bnot (?:be used )?(?:for|to) (?:\\w+ ){0,3}?${SELL}\\b[^.]{0,40}`, 'i'),
  /\b(?:pas|aucune?|non) (?:de |à la )?sollicitations?\b[^.]{0,60}/i,
  /\bne (?:\S+ ){0,3}?(?:pas|jamais) (?:\S+ ){0,4}?(?:courriels?|messages?|offres?|sollicitations?|communiqu\S+|publicit\S+) (?:\S+ ){0,2}?(?:publicitaires?|commercia\S+|promotionnels?|non sollicit\S+)[^.]{0,40}/i
];
/** Removes each part from `open` to `close` in one pass (a page made to be slow cannot hold the job up). */
function cut(s: string, open: RegExp, close: (m: string) => string): string {
  let out = '', at = 0;
  const low = s.toLowerCase();
  for (const m of s.matchAll(open)) {
    if (m.index < at) continue;
    const end = low.indexOf(close(m[0].toLowerCase()), m.index + m[0].length);
    out += `${s.slice(at, m.index)} `;
    if (end < 0) return out;
    at = end;
  }
  return out + s.slice(at);
}
// A page that shows an address or a phone number of another country: only the laws of Canada and the United States are built in, so a person looks.
const COUNTRIES = '(?:United Kingdom|UK|England|Scotland|Wales|Ireland|Australia|New Zealand|India|Pakistan|Bangladesh|Sri Lanka|Philippines|Singapore|Malaysia|Indonesia|Thailand|Vietnam|China|Hong Kong|Taiwan|Japan|South Korea|United Arab Emirates|UAE|Saudi Arabia|Qatar|Israel|T(?:u|ü)rkiye|Turkey|Egypt|Morocco|Nigeria|Ghana|Kenya|South Africa|Germany|Deutschland|France|Spain|Espa(?:n|ñ)a|Portugal|Italy|Italia|Netherlands|Belgium|Belgique|Switzerland|Suisse|Schweiz|Austria|Poland|Polska|Czech Republic|Czechia|Slovakia|Hungary|Romania|Bulgaria|Greece|Croatia|Serbia|Ukraine|Russia|Sweden|Norway|Denmark|Finland|Iceland|Estonia|Latvia|Lithuania|Luxembourg|Malta|Cyprus|Mexico|M(?:e|é)xico|Brazil|Brasil|Argentina|Chile|Colombia|Peru|Panama|Costa Rica|Jamaica|Bahamas|Barbados|Bermuda|Cayman Islands|Trinidad|Dominican Republic)';
const FOREIGN: RegExp[] = [
  // +44 20 7946 0000, 0049 30 ...; and the islands that share +1
  /(?<![\d+])(?:\+|00)\s?[2-9]\d{0,2}[\s().-]{0,3}(?:\d[\s().-]{0,3}){6,12}(?!\d)/,
  /(?<![\d+])(?:\+?1[\s.-]?)?\(?(?:242|246|264|268|284|345|441|473|649|658|664|721|758|767|784|809|829|849|868|869|876)\)?[\s.-]{1,2}\d{3}[\s.-]\d{4}(?!\d)|\+1(?:242|246|264|268|284|345|441|473|649|658|664|721|758|767|784|809|829|849|868|869|876)\d{7}(?!\d)/,
  // a British postcode, or a street number or postal code with the country after it (Jamaica, NY is not one)
  /\b[A-Z]{1,2}\d[A-Z\d]? \d(?!ST\b|ND\b|RD\b|TH\b)[ABD-HJLNP-UW-Z]{2}\b/,
  new RegExp(`\\b\\d{1,6}\\b[^\\d]{3,90}?,\\s{0,5}${COUNTRIES}\\b(?!,? [A-Z]{2}\\b)|\\b\\d{4,6}\\b[^\\d]{0,60}?,\\s{0,5}${COUNTRIES}\\b(?!,? [A-Z]{2}\\b)`)
];
/** What is read of a page: a contact page is far smaller. */
const MAX_HTML = 600_000;

export interface PageFound { shown: boolean; named: boolean; person: boolean; refuses: string | null; /** an address or phone number outside Canada and the United States */ foreign: string | null }
export function readContactPage(html: string, want: { email: string; organization: string; person?: string | null }): PageFound {
  const page = html.slice(0, MAX_HTML);
  // hidden parts a visitor never sees do not count as published
  const visible = cut(cut(page, /<!--/g, () => '-->'), /<(?:script|style|noscript|template)\b/gi, (m) => `</${m.slice(1)}`)
    .replace(/<[^<>]{0,800}\bdata-cfemail="([0-9a-f]{6,400})"[^<>]{0,800}>/gi, (_, h: string) => ` ${cfMail(h)} `);
  const links: string[] = [...visible.matchAll(/href\s{0,5}=\s{0,5}["']\s{0,5}mailto:([^"'?<>]{3,300})/gi)].map((m) => { const s = decode(m[1]!); try { return decodeURIComponent(s); } catch { return s; } })
    .concat([...visible.matchAll(/\/cdn-cgi\/l\/email-protection#([0-9a-f]{6,400})/gi)].map((m) => cfMail(m[1]!)));
  // a block ends a sentence; a line break in the source does not
  const text = decode(visible.replace(/<\/?(?:b|i|strong|em|span|a|wbr)\b[^<>]{0,2000}>/gi, '').replace(/<[^<>]+>/g, ' . ')).replace(/[\s\u00a0]+/g, ' ');
  // the parts of an address stand in blocks of their own: read them as one line. A link to call holds the number too
  const flat = [...visible.matchAll(/href\s{0,5}=\s{0,5}["']\s{0,5}tel:([^"'<>]{5,40})/gi)].map((m) => decode(m[1]!)).concat(decode(visible.replace(/<\/?(?:b|i|strong|em|span|a|wbr)\b[^<>]{0,2000}>/gi, '').replace(/<[^<>]+>/g, ', ')).replace(/[\s\u00a0]+/g, ' ').replace(/(?: ?, ?){2,}/g, ', ')).join(' | ');
  const foreign = FOREIGN.map((r) => r.exec(flat)?.[0]).find(Boolean) ?? /"addressCountry"\s{0,5}:\s{0,5}"(?!(?:CA|CAN|Canada|US|USA|United States[^"]{0,20})")([^"<>]{2,40})"/i.exec(page)?.[1] ?? null;
  const mail = want.email.toLowerCase();
  const all: string[] = `${links.join(' ')} ${text}`.toLowerCase().split(/[^a-z0-9._%+'@-]+/).map((w) => w.replace(/^[.'-]+|[.'-]+$/g, ''));
  // the page names the business, without "Inc." and the like. Whose website it is, the database decides from the domain
  const name = words(want.organization).replace(/\b(inc|ltd|limited|corp|corporation|co|company|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const title = [/<title[^<>]{0,200}>([^<]{1,300})/i.exec(page)?.[1], /<meta[^<>]{0,200}og:site_name["'][^<>]{0,50}content=["']([^"'<>]{1,200})/i.exec(page)?.[1]].filter(Boolean).join(' ');
  // an address is not a name
  const seen = ` ${words(decode(title))} ${words(text.replace(/[^\s@]{1,100}@[^\s@]{1,200}/g, ' '))} `, person = words(want.person ?? '');
  const refuses = REFUSES.map((r) => r.exec(text)?.[0]).find(Boolean) ?? (asksNoMail(text) ? 'it asks for no such email' : null);
  return { shown: all.includes(mail), named: name.length >= 3 && seen.includes(` ${name} `), person: person.length >= 2 && seen.includes(` ${person} `), refuses: refuses ? refuses.trim().slice(0, 160) : null, foreign: foreign ? foreign.trim().slice(0, 80) : null };
}
