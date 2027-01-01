// Read only (REQ-105, REQ-148): shop items whose day price does not fit their own weekend and week price, and what the shop's page says beside it.
// For a public log: numbers and words about prices only. Every other word is an underscore, no shop, item or address is named.
import postgres from 'postgres';
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const [n] = await sql`select count(*) filter (where price_day_cents is not null)::int as with_day, count(*) filter (where price_day_cents is not null and (price_weekend_cents is not null or price_week_cents is not null))::int as with_more,
  count(*) filter (where price_weekend_cents > price_day_cents * 2)::int as weekend_2, count(*) filter (where price_weekend_cents > price_day_cents * 3)::int as weekend_3, count(*) filter (where price_week_cents > price_day_cents * 7)::int as week_7,
  count(*) filter (where price_weekend_cents > price_day_cents * 3 or price_week_cents > price_day_cents * 7)::int as odd,
  count(distinct business_id) filter (where price_weekend_cents > price_day_cents * 3 or price_week_cents > price_day_cents * 7)::int as odd_shops from app.source_item where ref is not null and gone_at is null`;
console.log('counts', JSON.stringify(n));
const rows = await sql`select distinct on (b) b, n, url, price_day_cents d, price_weekend_cents e, price_week_cents w from (select business_id b, count(*) over (partition by business_id)::int n, url, price_day_cents, price_weekend_cents, price_week_cents from app.source_item
  where ref is not null and gone_at is null and url is not null and (price_weekend_cents > price_day_cents * 3 or price_week_cents > price_day_cents * 7)) x order by b, url`;
const KEEP = /^(?:\$?[\d.,]+\$?|[$/|:().,+-]+|\/?(?:half|full|one|two|three|first|1st|2nd|each|per|every|after|then|add|additional|addtl|extra|supplemental|following|next|minimum|min|rate|rates|price|prices|pricing|rental|rentals|rent|from|starting|day|days|daily|night|nights|nightly|hour|hours|hr|hrs|h|week|weeks|weekly|weekend|weekends|weekday|month|monthly|deposit|retail|replacement|value|sale|buy|season|jour|jours|journée|semaine|fin|de|par|la|le|supplémentaire|additionnel|a|an|the|for|to|and|or|is|of)s?[:,.)]?)$/i;
for (const r of rows.sort((a, b) => b.n - a.n).slice(0, 25)) {
  let said;
  try {
    const page = await (await fetch(r.url, { signal: AbortSignal.timeout(20_000) })).text();
    const t = page.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&#36;/g, '$').replace(/&(?:nbsp|#160);/g, ' ').replace(/\s+/g, ' ');
    const at = t.search(new RegExp(`\\$\\s?${Math.floor(r.d / 100)}(?:\\.\\d\\d)?(?![\\d,])`));
    said = at < 0 ? 'the day price is not in the words of the page' : t.slice(Math.max(0, at - 220), at + 260).split(' ').map((w) => (KEEP.test(w) ? w : '_')).join(' ').replace(/(?:_ ?){2,}/g, '_ ');
  } catch (e) { said = `page not read: ${e.name}`; }
  console.log(JSON.stringify({ items: r.n, day: r.d / 100, weekend: r.e && r.e / 100, week: r.w && r.w / 100 }), said);
}
await sql.end();
