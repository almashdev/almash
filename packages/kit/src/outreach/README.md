# outreach: letters to the press and to businesses (REQ-161)

The Growth agent finds local papers, blogs and businesses a brand wants to work with. The site reads the page that shows their address, writes the letter from a template an Admin has read, sends it and follows up once. Everything arrives off.

| Part | What |
| --- | --- |
| `sql/outreach.sql.tmpl` | tables `outreach_kind`, `outreach_story`, `outreach_contact`, `outreach_message`, the one settings row `outreach_setting`, all rules, the calls |
| `sql/review-asks.sql.tmpl` | every customer is asked for a review: see the end |
| `outreach` | `runOutreach(deps)` for the tick, `outreachAction(deps, body)` for the page's route, `readContactPage`, `outreachEmail`, `outreachRows` for a list in the phone app |
| `outreach/Outreach` | the Admin page: Kinds, Who, Words |
| `outreach/outreach.css` | `--brand --on-brand --text --surface --soft --line --alert --focus --radius` on `.ako` |
| `src/outreach/seeds/<brand>.sql` | the first letters of each brand |
| `src/outreach/growth-brief.md` | the section for the Growth agent's instructions |

## Rules, all in the database

- The address stands on the business's own website: the site reads the page itself (`supply/guarded-fetch`: public web servers only, checked at each redirect). A directory, a social page, a page that asks not to be written to, or a site that does not carry the business's name is held. The proof is kept, and read again after 60 days.
- A page with an address or a phone number outside Canada and the United States waits for an Admin, who says ready or close. An agent cannot.
- Insurers and brokers are refused from the start (`outreach_setting.refuse`).
- Never somebody we know by address, website or name, somebody who wrote to us, or somebody who just got another letter of ours. One letter for each business, one follow-up within 14 days of the first letter or none, none after an answer.
- Only Canada and the United States: the laws of other countries are not built in.
- Name, mailing address, website, an email address or phone number, reason and one-click unsubscribe are in every letter; a letter to the United States that offers something also says "This is an advertisement from <brand>" (`outreach_kind.advert`, off for questions to an editor: have a lawyer look at that choice). `app.outreach_queue` refuses a letter that lacks one. No mailing address, website, email or phone in the settings: nothing is sent.
- Working days without the holidays of both countries, 10:00 to 16:00, a daily number for each kind, 20 a day for all together and never more. Day, hours, numbers and whom we know are checked in the tick and once more when the sender takes the letter (`app.outreach_claim`).
- An answer is known by our contact's address, its mail domain or the domain of its page, and from any other sender by our subject (each holds the name of the business) or by the email it answers. "Stop" puts both addresses on the stop list and ends the follow-up. One complaint, or more than 3 in 100 returned (at least 2), stops the kind with a To do for an Admin.
- A kind goes on only after an Admin, a person, pressed "I have read this letter". Other words switch it off again. An agent's account can do neither.
- Every letter has at least one fact with its page, and every figure stands in a fact. Articles carry their sources and a day until which they hold.
- An agent picks one of our first lines by number. It never writes words that go out.

## Steps for a business

1. **Migration**: `outreach.sql.tmpl` after platform, alerts, role-agents and inbound-mail, with `patch-fn.sql.tmpl` in front (it adds `in_reply_to` to `app.inbound_mail_take`) (`{{STAFF_TABLE}}`, `{{STAFF_ACTIVE}}`, `{{STAFF_ADMIN}}`, `{{TIMEZONE}}`), then the hooks below, then `seeds/<brand>.sql`. When inbound-mail comes later: `create trigger inbound_mail_outreach after insert on app.inbound_mail for each row execute function app.outreach_inbound();`. The inbound webhook gives `in_reply_to` (the In-Reply-To header) to `inbound_mail_take`. Without inbound-mail, call `app.outreach_reply(from, subject, body, in_reply_to)` where emails arrive, and let `_outreach_people` also name who wrote to you.
2. **Tick**: `runOutreach` after the email sender, in the same job: customer email never waits for the pages it reads (at most 3 pages and 20 seconds in all). The sender asks for each letter right before it sends: with `runOutbox`, `state.mayLeave = (id) => app.outreach_claim(id)`; a sender of its own calls it in its claim. It is true for every other email. A no comes back as `suppressed`: write that down only on a row that still waits (`where status = 'queued'`), because a no can also mean "it went already". Without it nothing checks the day, the hours and the numbers between the tick and the sending. `db` calls the four functions as the server role; `look` is the brand's email look; `unsubscribeUrl` is the link of its marketing emails; `userAgent` names the site.
3. **Answers**: an answer to a letter is no new lead. Where every email becomes a lead (`mail-answer`), ask `app.outreach_is_answer(from, subject, in_reply_to)` before `app._mail_desk` and skip it when true.
4. **Door and route**: `outreach_read`, `outreach_save`, `outreach_settings_save` with the signed-in Admin's id. Route `/api/staff/outreach` with `outreachAction`.
5. **Page**: Admin > Marketing > Outreach with `<Outreach />` and its CSS. Menu line "Outreach", Admin only. Link target of the To do `outreach_stopped`.
6. **Phone app**: `outreachRows(data, url)` fills the app's own list screen; switches and words open the website page.
7. **Registries**: the email code `outreach_letter` (marketing, sender and reply address that people read) and the To do `outreach_stopped`.
8. **Deleting a person**: `app.outreach_forget(email)`. The stop list keeps the address, and `outreach_stop_domain` the domains of their mail and page, so nobody there gets a letter again.
9. **Tests**: a known customer, supplier, partner and lead each refuse; no mailing address sends nothing.
10. **Guide line**: "Marketing > Outreach: read the sample letter, then switch the kind on. The Growth agent finds who to write to. Who shows everybody we wrote to and why somebody was held."

A business that pins what its server may call keeps: `outreach_checks_due`, `outreach_checked`, `outreach_run`, `outreach_queue`, `outreach_claim`, `outreach_reply`, `outreach_is_answer`, `outreach_answer`, `outreach_work`, `outreach_read`, `outreach_tool`, `outreach_save`, `outreach_settings_save`, `outreach_forget`.

## Hooks (`create or replace`, with `set search_path = app, pg_temp`)

| Hook | Gives | Until it is written |
| --- | --- | --- |
| `_outreach_brand()` | `{name, legal_name, site, address, email, phone}` from the settings; `email` or `phone` is enough | nothing is sent |
| `_outreach_people()` | one row for everybody you know: `why, name, email, site`, each may be null but `why`. Customers, suppliers, partners, leads, applicants. The kit compares address, mail domain (not gmail and the like), website and name | everybody is refused |
| `_outreach_elsewhere(email, domain)` | the reason when another letter of ours went to them lately | not asked |
| `_outreach_put(p)`, `_outreach_mail(ids)`, `_outreach_pull(id, why)` | put in, look up and take back in the outbox | `app.notification_outbox` |
| `_outreach_stopped(email)`, `_outreach_stop_list(email)` | the stop list | `app.email_suppression` |
| `_outreach_tell(kind, title, why)` | the To do for an Admin | `app.todo` |

`outreach_setting.refuse` is a regular expression on name and website for companies a business never writes to.

```sql
create or replace function app._outreach_people() returns table (why text, name text, email text, site text) language sql stable security definer set search_path = app, pg_temp as $$
  select 'Already a customer', c.company, c.email, null from app.customer c union all select 'Already a lead', l.company, l.email, l.website from app.lead l $$;
```

`_outreach_mail(ids)` also gives `message_id`, the id the email provider gave: an answer is matched by it.

Two brands already write to businesses. These bodies come from reading their migrations and were not run there:

```sql
-- Ajar: a renter's request and the invitation to claim a page
create or replace function app._outreach_elsewhere(p_email text, p_domain text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select 'They got a request or an invitation of ours' where exists (select 1 from app.notification_outbox o where o.template in ('business_request_new', 'business_claim_invite')
      and o.created_at > now() - interval '90 days' and (lower(o.to_address) = p_email or app.outreach_mail_domain(o.to_address) = p_domain))
    or exists (select 1 from app.source_claim_mail m where m.status <> 'held' and (lower(m.to_email) = p_email or app.outreach_mail_domain(m.to_email) = p_domain)) $$;
-- Boook: a guest's request and the supplier invitation
create or replace function app._outreach_elsewhere(p_email text, p_domain text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select 'They got a request or an invitation of ours' where exists (select 1 from app.notification_outbox o where o.template in ('supply_ask_open', 'supply_invite')
      and o.created_at > now() - interval '90 days' and (lower(o.to_address) = p_email or app.outreach_mail_domain(o.to_address) = p_domain))
    or exists (select 1 from app.supply_business b where b.invited_at is not null and (b.contact_email = p_email or app.outreach_mail_domain(b.contact_email) = p_domain)) $$;
```

The other way round too: before those invitations leave, skip an address where `exists (select 1 from app.outreach_contact c where c.email = <address> and c.status in ('sent', 'replied', 'declined'))`.

## Who fits which business

The letters are in `seeds/`. Each holds only what the brand's own public pages say; the page stands beside each fact. Amounts an Admin can change are not typed: the letter links to the page.

| Brand | Kinds, and who takes the answers | Mailing address setting | Does not fit |
| --- | --- | --- | --- |
| Ajar | press (growth), equipment_owner (sales) | `invite_mail_address` | rental shops: they get the invitation to claim their page |
| Boook | press with an article on Toronto's rules for short stays (growth), host_business, referral_partner (sales) | `supply_mail_address` | businesses it already invited |
| CleanGuys | press (growth), property_manager (sales), crew_company (ops) | `mailing_address` | private homes |
| Zillions | press (growth), print_shop (ops), partner (sales) | none found: add one | |
| AdRunners | press (growth), local_business, referral_partner (sales) | `mail_address` | distributors: those are jobs, on the careers page |
| BuyBack | press (growth), company_devices (sales) | `company_address` | private sellers, repair shops |
| TokenRocket | press (growth), project (sales) | `brand.mailing_address` | anonymous projects, and teams outside Canada and the United States |
| PiggyBank | press (growth), concierge_business (sales) | `postal_address` | concierge_business stays off while `/licensing` is closed |

PiggyBank keeps its tables in `pb`, and its email queue takes marketing only to leads who agreed: it writes `_outreach_put`, `_outreach_mail`, `_outreach_pull`, `_outreach_stopped`, `_outreach_stop_list` and `_outreach_tell` itself, and needs `app.audit_log` in the shape of `platform.sql.tmpl`.

## Ask every customer for a review

Every customer is asked, with the same link, whatever they thought of us. Nothing is given for a review. What was there on January 2, 2027:

| Brand | Asks today | Missing |
| --- | --- | --- |
| Ajar | both sides, after the rental closes | the reminder |
| Boook | after check-out, one reminder | the Google link is shown only from 4 stars: show it to all (the answer of the review call in 0032, `v_rating >= 4`) |
| CleanGuys | once, a day after the job | jobs without a crew company are never asked (0066, `fleet_id is not null`); the reminder |
| Zillions | in the delivered email | the reminder |
| AdRunners | in the email after the run | the public link is shown only from 4 stars and lower marks are stored as private (0048): show the link to all; the reminder |
| BuyBack | after the payout, one reminder | left out: walk-ins, sellers whose price went down after inspection, sellers who wrote in the last three days, failed payouts (0033). The price and the message rules leave out unhappy people |
| TokenRocket | only when staff press it | the ask itself and the reminder |
| PiggyBank | once after a paid concierge order | cardholders marked for a person only (0120); the reminder |

`sql/review-asks.sql.tmpl` closes the gaps: one ask and one reminder, off until an Admin switches it on, nothing about work from before that, one ask for one customer in 90 days however often they came, and `app.review_asks_state(days)` counts who was left out and why: no address, emails that come back, unsubscribed, asked already, finished too long ago (also when it was switched off in between).

1. Write `_review_work(since)`: all finished work, with `reviewed`. Never filter by stars, complaint or refund. A brand with its own first ask gives `asked_at` and gets only the reminder.
2. Write `_review_send(ref, step)`: the brand's own email, step 1 or 2, with the brand's unsubscribe link in html, text and `unsubscribe_url`. It gives back the id of the email in `app.notification_outbox`; an email without that link does not leave. An outbox of its own: write `_review_link_ok(id)` too. Where the brand sends its own reminder, leave this part out.
3. `app.review_asks()` once an hour, `app.review_asks_switch(admin, on, ask_days, remind_days, again_days)` behind an Admin setting.

## Calls for the engine

| Call | Arguments | Answer |
| --- | --- | --- |
| `app.outreach_work(role, now)` | `growth` | rows for `app._agent_work`: source, ref, kind, title, detail, priority. One a working day while a kind wants more, else none |
| `app.outreach_tool(staff)` | the agent's account | kinds (who, openings, wanted), stories, contacts with status and reason. No addresses, no letters |
| `app.outreach_save(staff, p)` to add | `kind, organization, email, page_url, country (CA, US), opening (1 to 9), person, role, city, story` | `{ok, id, status, next}` or a refusal in plain words. Growth only |
| `app.outreach_save(staff, p)` to record | `id, outcome (published, declined, close, note, ready), published_url, note` | `{ok, id}`. Growth, and the agent who takes that kind's answers; `ready` only an Admin |
| `app.outreach_answer(from, subject, in_reply_to)` | of an email that arrived | null, or `{role, contact, kind, organization, status, answer, wrote {subject, body}, steps}`. Give it to that role with `wrote` and `steps`. `answer` false: send nothing back |
| `app.review_asks_state(days)` | 30 | `{enabled, finished, asked, reminded, reviewed, waiting, left_out}` for Customer service |

Words for the tools: `outreach`, `outreach_add`, `outreach_record`. Adding sends nothing. No call touches money.

The calls of an agent with one payload each, and what they refuse: `src/agents/PARTS.md`.
