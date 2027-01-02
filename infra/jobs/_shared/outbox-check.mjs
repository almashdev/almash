// Read only: every outbox table, its rows by status and age, so a flood of old mail is seen before the tick is switched on.
// Then who waits for an answer, and the page errors of the last 7 days. The log is public: counts, dates and the first
// part of a path only, never a word that a person or an error message wrote.
import postgres from 'postgres';
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  const t = await sql`select table_schema||'.'||table_name as t from information_schema.tables where table_name ~ '(outbox|email_queue|sms_queue|text_queue|push_queue)' and table_schema in ('app','public','pb') order by 1`;
  console.log('tables', JSON.stringify(t.map((x) => x.t)));
  for (const { t: name } of t) {
    try {
      const cols = (await sql`select column_name from information_schema.columns where table_schema||'.'||table_name = ${name}`).map((c) => c.column_name);
      const st = cols.includes('status') ? 'status' : cols.includes('sent_at') ? "(case when sent_at is null then 'unsent' else 'sent' end)" : "'all'";
      const at = cols.includes('created_at') ? 'created_at' : cols.includes('at') ? 'at' : 'now()';
      const rows = await sql.unsafe(`select ${st}::text as status, count(*)::int as n, min(${at}) as oldest, max(${at}) as newest from ${name} group by 1 order by 1`);
      console.log(name, JSON.stringify(rows));
    } catch (e) { console.log(name, 'ERROR', String(e.message).slice(0, 160)); }
  }
  const has = async (name) => (await sql`select to_regclass(${name}) is not null as ok`)[0].ok;
  const show = async (label, needs, query) => {
    for (const n of needs) if (!(await has(n))) return;
    try { console.log(label, JSON.stringify(await sql.unsafe(query))); } catch (e) { console.log(label, 'ERROR', e.code ?? 'unknown'); }
  };
  await show('chats by status and last writer', ['app.chat_conversation', 'app.chat_message'], `
    select c.status, m.sender as last_writer, count(*)::int as n, min(m.at)::date as oldest, max(m.at)::date as newest
    from app.chat_conversation c join lateral (select sender, at from app.chat_message where conversation_id = c.id order by id desc limit 1) m on true group by 1, 2 order by 1, 2`);
  // pages told to Bing (REQ-151): sent = Bing took them; what waits for more than a day was refused or never sent
  for (const t of ['app.indexnow_queue', 'zil.indexnow_queue']) await show('pages told to Bing', [t], `
    select count(*) filter (where sent_at is not null)::int as sent, max(sent_at) as newest, count(*) filter (where sent_at is null)::int as waiting, min(queued_at) filter (where sent_at is null) as waiting_since from ${t}`);
  // is the site found (REQ-155): what verified Google and Bing crawlers read, and who came from a search engine or an AI, by week
  await show('crawler pages by week', ['app.crawler_minute'], `
    select date_trunc('week', minute)::date as week, engine, sum(hits)::int as pages, sum(e5xx)::int as failed, sum(slow)::int as slow, (sum(ms_sum) / greatest(sum(hits), 1))::int as ms from app.crawler_minute group by 1, 2 order by 1, 2`);
  await show('crawler pages by day', ['app.crawler_minute'], `
    select minute::date as day, engine, sum(hits)::int as pages, sum(e5xx)::int as failed, sum(slow)::int as slow, (sum(ms_sum) / greatest(sum(hits), 1))::int as ms from app.crawler_minute group by 1, 2 order by 1, 2`);
  const from = `case when referrer ~* '^https?://([a-z0-9-]+[.])*google[.]' then 'google' when referrer ~* '^https?://([a-z0-9-]+[.])*bing[.]com' then 'bing' when referrer ~* 'search[.]brave[.]com' then 'brave'
    when referrer ~* 'duckduckgo[.]com|search[.]yahoo[.]|ecosia[.]org' then 'other search' when referrer ~* 'chatgpt[.]com|openai[.]com|perplexity[.]ai|claude[.]ai|gemini[.]google|copilot[.]microsoft' then 'ai' end`;
  await show('visitors by week, and from where', ['app.visitor_signal'], `
    select week, count(*)::int as visitors, count(*) filter (where s = 'google')::int as google, count(*) filter (where s = 'bing')::int as bing, count(*) filter (where s = 'brave')::int as brave, count(*) filter (where s = 'other search')::int as other_search, count(*) filter (where s = 'ai')::int as ai
    from (select date_trunc('week', at)::date as week, visitor, max(${from}) as s from app.visitor_signal group by 1, 2) x group by 1 order by 1`);
  // the holiday greeting (REQ-132): on or off, whom it may reach, and what the last three holidays did
  await show('holiday greetings', ['app.greeting_settings', 'app.greeting_run', 'app.greeting_send'], `
    select s.enabled, s.from_hour, case when to_jsonb(app.greeting_ready()) in ('true', 'false') then to_jsonb(app.greeting_ready()) = 'true' else (to_jsonb(app.greeting_ready()) ->> 'address') is not null end as address, (to_jsonb(app.greeting_ready()) ->> 'room')::int as room,
      (select count(*)::int from app.greeting_people()) as customers, (select count(*)::int from app.greeting_people() p where app.greeting_may(p.email)) as agreed,
      (select jsonb_agg(x order by x ->> 'day' desc) from (select jsonb_build_object('day', r.on_date, 'holiday', r.code,
        'emails', (select jsonb_object_agg(w.status, w.n) from (select status, count(*) as n from app.greeting_send where run_id = r.id group by 1) w)) as x
        from app.greeting_run r order by r.on_date desc limit 3) y) as last
    from app.greeting_settings s`);
  // leads nobody answered: what each one is and why an agent skips it. No name, address, place or words
  const why = `m.domain ~ 'example\\.(com|org|net)$|\\.(test|invalid)$|(^|\\.)(almash|cleanguys)\\.ca$' or concat_ws(' ', l.name, l.message) ~* '\\mtest'`;
  await show('leads with no first answer', ['app.lead', 'app.agent_item'], `
    select l.created_at::date as day, l.form, l.source = 'unfinished_form' as unfinished, l.service_slug as service, l.in_service_area as in_area, l.email is not null as email, l.phone is not null as phone, l.message is not null as message,
      (${why}) as test, l.owner_id is not null as taken, l.last_contact_at is not null as contacted, l.duplicate_of is not null as repeat, l.merged_into is not null as merged,
      (select count(*)::int from app.agent_item i where i.source_ref like '%' || l.id || '%') as agent_items, (select count(*)::int from app.todo d where d.lead_id = l.id and d.done_at is null) as open_todos,
      (select string_agg(q.status, ',') from app.quote_request q where q.lead_id = l.id) as requests
    from app.lead l cross join lateral (select split_part(lower(coalesce(l.email, '')), '@', 2) as domain) m where l.status = 'new' order by 1`);
  // was a message rightly closed as an advertisement? Signs only, never its words
  await show('messages marked as spam or waiting, their signs', ['app.lead'], `
    select l.created_at::date as day, l.status, l.duplicate_of is not null as repeat, l.message ~* 'https?://|www[.]' as link,
      l.message ~* '\\m(seo|rank(ing|ings)?|google|backlinks?|traffic|marketing|web ?(site )?(design|redesign|development)|advertis|leads|outsourc|funding|loan|crypto|guest post)' as advert_words,
      l.message ~* '\\m(clean|window|gutter|pressure|wash|snow|lawn|junk|quote|estimate|my (house|home|place|driveway))' as service_words,
      coalesce(right(regexp_replace(l.phone, '[^0-9]', '', 'g'), 10) ~ '^(416|647|437|905|289|365|742|519|226|548|705|249|613|343|753|807)', false) as ontario_phone, round(length(l.message), -2) as about_letters
    from app.lead l where l.message is not null and l.status in ('spam', 'new') and l.created_at > now() - interval '60 days' order by 1 limit 30`);
  await show('open chat To dos', ['app.todo', 'app.agent_item'], `
    select d.created_at::date as day, d.kind, split_part(coalesce(d.source, '-'), ':', 1) as source, d.role, d.assignee is not null as given, count(*)::int as n
    from app.todo d where d.done_at is null and (d.kind ~ 'chat|handback|reply' or d.url ~ '/chat' or d.title ~* 'chat') group by 1, 2, 3, 4, 5 order by 1`);
  await show('To dos open by kind', ['app.todo'], `select kind, role, count(*)::int as n, min(created_at)::date as oldest from app.todo where done_at is null group by 1, 2 order by 3 desc`);
  // the shape of a message: its small plain words only. Names, quoted parts, addresses and anything with a digit read as _
  const shape = (m) => String(m).slice(0, 400).replace(/(["'`]).*?\1/g, '_').split(/\s+/).map((w) => (/^[a-z]{1,14}[.,:;]?$/.test(w) ? w : '_')).join(' ').replace(/_( _)+/g, '_').slice(0, 160);
  for (const t of ['app.site_error', 'app.client_error']) {
    await show(`${t}, last 7 days`, [t], `
      select split_part(split_part(coalesce(path, '-'), '?', 1), '/', 2) as part, count(*)::int as n, max(at)::date as newest,
        count(distinct md5(coalesce(message, '')))::int as different from ${t} where at > now() - interval '7 days' group by 1 order by 2 desc limit 20`);
    if (await has(t)) for (const r of await sql.unsafe(`select split_part(split_part(coalesce(path, '-'), '?', 1), '/', 2) as part, message, count(*)::int as n, min(at) as first, max(at) as last from ${t} where at > now() - interval '7 days' group by 1, 2 order by 3 desc limit 12`)) {
      console.log(' ', r.part, r.n, r.first.toISOString().slice(0, 16), r.last.toISOString().slice(0, 16), shape(r.message));
    }
  }
  // Can we serve what came in? Every table of leads, requests, orders and applications: rows by state, our own tests apart. And who could do it: crews, print shops and distributors, by state. Then who
  // can do the work: listed businesses that joined, and staff by role. Counts, codes and dates only.
  const asks = await sql`select c.table_schema as s, c.table_name as t, array_agg(c.column_name::text) as cols from information_schema.columns c
    join information_schema.tables b using (table_schema, table_name) where b.table_type = 'BASE TABLE' and c.table_schema in ('app', 'public', 'bb', 'tr', 'zil')
    and c.table_name ~ '(^|_)(lead|quote|request|ask|enquiry|enquiries|order|booking|application|offer|intake)s?$' group by 1, 2 order by 1, 2`;
  const ours = `'@([a-z0-9-]+[.])*(example[.](com|org|net|test)|almash[.]ca|ajar[.]rent|boook[.]ca|cleanguys[.]ca|zillions[.]ink|tokenrocket[.]ca|buybackprogram[.]ca|adrunners[.]ca)$|[.](test|invalid)$'`;
  for (const { s, t, cols } of asks) {
    const state = ['status', 'state', 'stage'].find((c) => cols.includes(c));
    const email = ['email', 'contact_email', 'guest_email', 'customer_email'].find((c) => cols.includes(c));
    const day = cols.includes('created_at') ? 'min(created_at)::date as oldest, max(created_at)::date as newest' : 'null as oldest, null as newest';
    try {
      const rows = await sql.unsafe(`select ${state ? `case when ${state}::text ~ '^[a-z_]{1,30}$' then ${state}::text else 'other' end` : "'all'"} as state,
        ${email ? `coalesce(${email}::text ~* ${ours}, false)` : 'false'} as our_test, count(*)::int as n, ${day} from ${s}.${t} group by 1, 2 order by 1, 2`);
      if (rows.length) console.log('asked', `${s}.${t}`, JSON.stringify(rows));
    } catch (e) { console.log('asked', `${s}.${t}`, 'ERROR', e.code ?? 'unknown'); }
  }
  await show('rental shops listed and joined', ['app.source_business'], `select count(*) filter (where listed)::int as listed, count(*) filter (where claimed_at is not null)::int as joined from app.source_business`);
  await show('local businesses listed and joined', ['app.supply_business'], `select count(*) filter (where status = 'listed')::int as listed, count(*) filter (where status = 'listed' and customer_id is not null)::int as joined from app.supply_business`);
  await show('staff by role', ['app.staff'], `select coalesce(to_jsonb(x) ->> 'role', 'unknown') as role, count(*)::int as n from app.staff x where coalesce((to_jsonb(x) ->> 'active')::boolean, true) group by 1 order by 1`);
} catch (e) { console.log('ERROR', String(e.message).slice(0, 200)); }
await sql.end();
