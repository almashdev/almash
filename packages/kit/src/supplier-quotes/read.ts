// What plain code reads from a supplier's quote: the text of an email, a chat or a PDF. Nothing is guessed: a price with no
// currency, or several prices, is left for the person with the reason. Pure, unit tested.
export interface QuoteRead { supplier: string | null; quoted_on: string | null; currency: string | null; unit_price: number | null; price_terms: string | null; moq: number | null; shipping: string | null;
  lead_time: string | null; samples: string | null; card: 'yes' | 'no' | null; other_payment: string | null; link: string | null; /** a price is in the text, read or not */ priced: boolean; problems: string[] }

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** The first day in a line that can be read one way only: 2026-09-14, Sep 14, 2026, 14 September 2026. 03/04/2026 could be two days: null. */
export function dayIn(s: string): string | null {
  const iso = /\b(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(s), md = /\b([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b/i.exec(s), dm = /\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3})[a-z]*\.?[\s,-]+(20\d\d)\b/i.exec(s);
  const num = /\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d)\b/.exec(s), a = Number(num?.[1]), b = Number(num?.[2]);
  const [y, m, d] = iso ? [+iso[1]!, +iso[2]!, +iso[3]!] : md ? [+md[3]!, MONTHS.indexOf(md[1]!.toLowerCase()) + 1, +md[2]!] : dm ? [+dm[3]!, MONTHS.indexOf(dm[2]!.toLowerCase()) + 1, +dm[1]!]
    : num && a > 12 ? [+num[3]!, b, a] : num && (b > 12 || a === b) ? [+num[3]!, a, b] : [0, 0, 0];
  return m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate() ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
}

// Numbers are written two ways: 1,234.50 and 1.234,50. What is certain is read; what could be either is left for the person.
const TOKEN = String.raw`\d{1,3}(?:[ ']\d{3})+[.,]\d{1,4}(?!\d)|\d[\d.,]*\d|\d`;
/** Surely written with a decimal comma: 1,50 or 0,125 or 1.234,50. */
const commaDecimal = (s: string) => /^(?:\d+,(?:\d{1,2}|\d{4})|0,\d{3}|\d{1,3}(?:\.\d{3})+,\d{1,4}|\d{1,3}(?:[ ']\d{3})+,\d{1,4})$/.test(s);
/** One amount as written; NaN when it cannot be told. `comma`: another amount of the same quote has a decimal comma. */
function amount(raw: string, comma: boolean): number {
  if (commaDecimal(raw)) return Number(raw.replace(/[. ']/g, '').replace(',', '.'));
  const s = raw.replace(/[ ']/g, '');
  if (/^\d+$/.test(s)) return Number(s);
  if (/^\d{1,3}(?:\.\d{3}){2,}$/.test(s)) return Number(s.replace(/\./g, ''));
  if (comma && /^[1-9]\d{0,2}[.,]\d{3}$/.test(s)) return NaN;
  return /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s) ? Number(s.replace(/,/g, '')) : NaN;
}
const inRange = (n: number) => n > 0 && n < 1e9;
/** A whole number of pieces: 5000, 5,000 or 5.000. "5 500" could be 5 of 500 ml: left empty. */
const pieces = (v: string): number | null => {
  const t = /\d[\d.,]*(?:[ ']\d{3}(?!\d))*/.exec(v)?.[0].replace(/[.,]$/, '');
  const n = t && /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+)$/.test(t) ? Number(t.replace(/[.,]/g, '')) : NaN;
  return inRange(n) ? n : null;
};
const termOf = (s: string): string | null => {
  const f = new Set([...s.matchAll(/\b(exw|ex[- ]?works?|ex[- ]?factory|fob|cif|ddp)\b/gi)].map((m) => { const t = m[1]!.toLowerCase(); return t.startsWith('ex') ? 'exw' : t; }));
  return f.size === 1 ? [...f][0]! : null;
};
/** The currency a text names. "$" or "¥" alone names none: it could be US, Canadian or Hong Kong dollars, yuan or yen. */
const currencyOf = (s: string): string | null => {
  const f = new Set<string>();
  for (const [re, c] of [[/\bUSD\b|\bUS\s?\$|\$\s?US\b/i, 'USD'], [/\bCAD\b|\bC(?:A|DN)?\$/i, 'CAD'], [/\b(CNY|RMB|yuan)\b/i, 'CNY'], [/\bEUR\b|€/i, 'EUR'], [/\bGBP\b|£/i, 'GBP'], [/\bHKD\b|HK\$/i, 'HKD']] as Array<[RegExp, string]>) if (re.test(s)) f.add(c);
  return f.size === 1 ? [...f][0]! : null;
};
const MONEY = new RegExp(String.raw`(?:(?:US|CA|C|HK)?\$|[€£¥]|\b(?:USD|CAD|CNY|RMB|EUR|GBP|HKD)\b)\s*[:=]?\s*\$?\s*(${TOKEN})|(${TOKEN})\s*(?:USD|CAD|CNY|RMB|EUR|GBP|HKD|yuan|€)(?![a-z])`, 'gi');
const CUR = String.raw`(?:(?:US|CA|C|HK)?\$|[€£¥]|USD|CAD|CNY|RMB|EUR|GBP|HKD|yuan)`, DASH = String.raw`(?:-|~|\u2013|\bto\b)`;
/** A number that goes on (1 250), a range (2.50 to 3.00) or a multiple (12k): not one price. */
const GOES_ON = new RegExp(String.raw`^[ ']\d{3}(?!\d)|^\s*${CUR}?\s*${DASH}\s*${CUR}?\s*\d|^\s?(?:k|m|thousand|million)\b`, 'i'), CAME_FROM = new RegExp(String.raw`\d[ ']$|\d\s*${CUR}?\s*${DASH}\s*${CUR}?\s*$`, 'i');
/** A price of a pack: USD 250 per 100 pcs, or "for 100 pcs: USD 250". */
const PACK_AFTER = new RegExp(String.raw`^\s*${CUR}?\s*(?:/|\bper\b|\bfor\b)\s*(?:\d|(?:a\s+)?(?:dozen|hundred|thousand)\b)`, 'i'), PACK_BEFORE = /\b(?:for|per)\s+\d[\d,.]*\s*[a-z]*\s*(?:is|[:=])?\s*(?:(?:US|CA|C|HK)?\$|[A-Z]{3})?\s*$/i;
const rawMoney = (s: string) => [...s.matchAll(MONEY)].map((m) => {
  const t = (m[1] ?? m[2])!, i = m.index + m[0].indexOf(t), before = s.slice(0, i), after = s.slice(i + t.length);
  return { t, odd: GOES_ON.test(after) || CAME_FROM.test(before), pack: !PER_UNIT.test(after.slice(0, 20).replace(PACK_AFTER, '#')) && (PACK_BEFORE.test(before) || PACK_AFTER.test(after)) || PACK_AFTER.test(after) };
});
const moneyIn = (s: string, comma = false, one = false) => rawMoney(s).map((m) => (m.odd || (one && m.pack) ? NaN : amount(m.t, comma))).filter((n) => Number.isNaN(n) || n > 0);
/** A second price without its currency: "USD 3.00 each, 1000 pcs 2.50 each". A size (2.5 cm) is not one. */
const bareMoney = (s: string) => /(?<![\d.,])\d+[.,]\d{2,4}(?![\d.,]*\d)(?!\s*(?:mm|cm|m|kg|g|oz|lbs?|in|inch|ft|%|x|\*)\b)/i.test(s.replace(MONEY, ' '));
const PER_UNIT = /\b(unit price|price per|each|ea)\b|(\/|\bper\s+)\s*(pcs?|pieces?|units?|sets?|pairs?|ea|bags?|box(es)?|rolls?|sheets?)\b/i;
const NOT_UNIT = /\b(total|amount|freight|shipping|courier|express|sample|samples|deposit|mou?ld|tooling|set-?up|paid|balance)\b/i;

/** Finishes a read: the problems a person must settle, each value left empty rather than guessed. */
function settle(r: Omit<QuoteRead, 'problems' | 'unit_price' | 'priced'>, prices: number[], taxed: boolean): QuoteRead {
  const problems: string[] = [];
  if (taxed) return { ...r, unit_price: null, priced: true, problems: ['The price includes tax: type it before tax.', ...(r.currency ? [] : ['The currency is not named: choose it.'])] };
  const own = [...new Set(prices)];
  let unit: number | null = null;
  if (own.some(Number.isNaN)) problems.push('A price could be read two ways (a comma, a space, a range or a pack): type it from the quote.');
  else if (own.length === 1) unit = own[0]!;
  else if (own.length) problems.push(`Several prices: ${own.slice(0, 6).join(', ')}. Type the right one, or add one quote for each quantity.`);
  else problems.push('No price was read: type it from the quote.');
  if (own.length && !r.currency) problems.push('The currency is not named: choose it.');
  return { ...r, unit_price: unit, priced: own.length > 0, problems };
}

/** What plain code reads from the text of an email, a chat or a PDF. */
export function readQuote(text: string, ctx: { today: string; suppliers?: Array<{ name: string }>; /** a piece of work: its price is the total */ work?: boolean }): QuoteRead {
  // our own earlier message, quoted under a reply, is not the supplier's answer
  const own = text.replace(/\r/g, '').split(/\n(?:On .{5,200} wrote:|-{2,}\s*Original Message|From: .+\n(?:Sent|Date): )/i)[0]!;
  const lines = own.split('\n').filter((l) => !/^\s*>/.test(l)).map((l) => l.replace(/\s+/g, ' ').replace(/\u2019/g, "'").trim()).filter(Boolean);
  // a line with several sentences is read sentence by sentence; a question is not an answer
  const parts = lines.flatMap((l) => l.split(/(?<=[.!?;])\s+(?=[A-Z])/)).filter((p) => !/\?\s*$/.test(p));
  const all = parts.join('\n');
  const find = (re: RegExp) => parts.find((p) => re.test(p))?.slice(0, 300) ?? null;
  // the sentences with a unit price: ex works ones first, then "per piece" ones, then any price that is not a total or a cost
  const priced = parts.map((p) => ({ p: p.split(/,\s+(?=(?:shipping|freight|sample|courier|total)\b)/i)[0]! })).filter((x) => !NOT_UNIT.test(x.p.replace(/\bsamples? (?:price )?(?:is |are )?free\b/i, '')) && moneyIn(x.p).length);
  const exw = priced.filter((x) => termOf(x.p) === 'exw'), per = priced.filter((x) => PER_UNIT.test(x.p));
  // a total with tax in it is not the price before tax: the subtotal is, or the person types it
  const TAX = /\b(?:HST|GST|PST|QST|VAT|tax(?:es)?)\b/i, SUB = /\bsub-?total\b|\bbefore tax\b/i, taxIn = (p: string) => /\b(?:incl\w*|with)\b[^\d]{0,20}\b(?:HST|GST|PST|QST|VAT|tax(?:es)?)\b|\btax(?:es)? incl/i.test(p) && !/\b(?:not|excl\w*)\b/i.test(p);
  const sums = parts.filter((p) => moneyIn(p).length && !/\b(deposit|balance|paid)\b/i.test(p)).map((p) => ({ p })), subs = sums.filter((x) => SUB.test(x.p));
  const plain = sums.filter((x) => !SUB.test(x.p) && !/^\W*(?:HST|GST|PST|QST|VAT|tax(?:es)?)\b/i.test(x.p)), totals = plain.filter((x) => /\btotal\b/i.test(x.p)), taxLine = sums.some((x) => /^\W*(?:HST|GST|PST|QST|VAT|tax(?:es)?)\b/i.test(x.p));
  const work = (taxLine || plain.some((x) => TAX.test(x.p) && taxIn(x.p))) && subs.length ? subs : totals.length ? totals : plain.length ? plain : subs;
  const use = ctx.work ? work : exw.length ? exw : per.length ? per : priced;
  const taxed = use.some((x) => taxIn(x.p)) || (!!ctx.work && taxLine && use !== subs);
  const from = use.map((x) => x.p).join('\n');
  const says = (re: RegExp): 'yes' | 'no' | null => {
    const p = parts.find((x) => re.test(x));
    return p ? (/\b(no|not|don'?t|do not|cannot|can'?t|unable|without)\b/i.test(p) ? 'no' : 'yes') : null;
  };
  const other = [[/\bT\/?T\b|wire transfer|bank transfer/i, 'Bank transfer'], [/e-?transfer/i, 'e-Transfer'], [/\bche(?:que|ck)s?\b/i, 'Cheque'], [/ali ?pay/i, 'Alipay'], [/pay ?pal/i, 'PayPal'], [/western union/i, 'Western Union'], [/\bL\/C\b/i, 'L/C'], [/trade assurance/i, 'Trade Assurance'], [/we ?chat pay/i, 'WeChat Pay']] as Array<[RegExp, string]>;
  const moq = /\b(?:MOQ|min(?:imum|\.)? order(?: quantity| qty)?)\b\D{0,25}?(\d{1,3}(?:[ ']\d{3})+(?!\d)|\d[\d.,]*\d|\d)(?!\s?k\b|\d)/i.exec(all)?.[1];
  const lead = /\b(?:lead ?time|production(?: time)?|delivery(?: time)?)\b[^\n\d]{0,40}(\d+\s*(?:(?:-|~|to|\u2013)\s*\d+\s*)?(?:(?:working|business|calendar)\s+)?(?:days?|weeks?))/i.exec(all)?.[1];
  const known = (ctx.suppliers ?? []).filter((s) => s.name.length > 3 && own.toLowerCase().includes(s.name.toLowerCase()));
  const company = /^(?:from|company|supplier|seller)?:?\s*([A-Z][\w&'., -]{3,90}?\bCo\.?,?\s*(?:Ltd|Limited)\b\.?)/im.exec(own)?.[1];
  const dated = parts.map((p) => (/\b(date|quoted|quotation|issued)\b/i.test(p) && !/\b(valid|until|expir)/i.test(p) ? dayIn(p) : null)).find((d) => d && d <= ctx.today);
  return settle({
    supplier: known.length === 1 ? known[0]!.name : company?.trim() ?? null, quoted_on: dated ?? null,
    currency: from ? currencyOf(from) ?? currencyOf(all) : null, price_terms: termOf(from) ?? termOf(all), moq: moq ? pieces(moq) : null,
    shipping: parts.find((p) => /\b(shipping|freight|courier|by sea|by air)\b/i.test(p) && moneyIn(p).length)?.slice(0, 300) ?? null,
    lead_time: lead?.replace(/\s+/g, ' ') ?? null, samples: find(/\bsamples?\b/i), card: says(/\b(credit cards?|visa|master ?card)\b/i),
    other_payment: other.filter(([re]) => parts.some((p) => re.test(p) && !/\b(no|not|don'?t|cannot|can'?t)\b/i.test(p))).map(([, l]) => l).join(', ') || null,
    link: /https?:\/\/[^\s<>")]+/i.exec(own)?.[0].replace(/[.,;]+$/, '').slice(0, 1000) ?? null
  }, use.flatMap((x) => [...moneyIn(x.p, rawMoney(all).some((m) => commaDecimal(m.t)), !ctx.work), ...(bareMoney(x.p) ? [NaN] : [])]), taxed);
}
