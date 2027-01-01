# @almash/kit/plans

A free tier and a paid tier for white-label owners and sales staff (REQ-041, REQ-115). Default: Free (the brand's address, a
"Powered by" line, 10 items, the brand's standard platform fee) and Pro at CA$15 a month (own domain with its certificate, no such
line, no item limit, own logo in emails). All of it is one settings row an Admin edits: `app.plan_setting`.

Offer only what the brand enforces: take a feature or a limit out of the settings row until the brand's code asks for it.

## What each part does

- `sql/plans.sql.tmpl`: subscriptions, one charge row per period, events, limits. A period is charged once whatever runs twice or
  crashes (the rules are at the top of the file).
- `plans/run` (server): `startPlanPurchase` (the first month, or an overdue month with another card), `planPaid` (after a pay link
  settles), `renewDue` (the tick).
- `PlanPicker`, `PlanBadge`, `plans/plans.css`: the screens. `plans/model`: types and words.

## Wire it up

1. Migration: `plans.sql.tmpl` after platform, alerts and payments, with `{{STAFF_TABLE}}`, `{{STAFF_ACTIVE}}`, `{{STAFF_ADMIN}}` and
   `{{TIMEZONE}}` filled. In the same migration update `app.plan_setting` to the brand's tiers and replace `app.plan_tell(jsonb)` if the
   brand has its own email templates. Give `app.plan_*` to the brand's door as its other functions.
2. Tick, each run: `await renewDue(db, { charge: cardsOn ? planCharge(adapter, db) : null })`.
3. Pay: the server action checks that the session owns `subject`, calls `startPlanPurchase` and sends the person to the pay page of
   `token`. After `settlePayLink`, in the page and in the webhook: `await planPaid(db, reference)`. The tick settles a lost answer.
4. Page: `<PlanPicker d={await rpc('plan_view', { p_subject })} action={planAction} />`. The action reads `do`: `choose` and `pay` go to
   step 3, `cancel` is `app.plan_cancel(subject, family)`, `resume` is `app.plan_resume(subject, family)`.
5. Ask everywhere the tier matters: `app.plan_allows(subject, 'own_domain' | 'no_badge' | 'own_email_logo')`, `app.plan_limit(subject,
   'items')` (null: no limit). Enforce a limit in the database function that adds the item. When a plan ends keep the items, and show
   the first ones up to the limit.
6. Admin: `app.plan_list`, `app.plan_grant(staff, {subject, plan, until, note})`, `app.plan_grant_end`, `app.plan_settings_set`.

Card details are saved with the first payment. There is no "change card" without a payment: the Airwallex adapter cannot save a card
alone. A person whose card fails pays the overdue month by a link with a new card, and that card is kept.

## Limits proposed for each brand (founder decision: all are settings)

| Brand | Subject | Free | Pro, CA$15 a month |
|---|---|---|---|
| Zillions print shops | `zil.tenants.id` | `<shop>.zillions.ink`, badge, `products` 25 | own domain, no badge, no limit, own logo in emails |
| CleanGuys subcontractors | the fleet id of `app.sub_site` | `<name>.cleanguys.ca`, badge, `services` 5 | the same four |
| Boook property owners | the owner's id | `/p/<handle>`, badge, `items` 3 homes | own domain, no badge, no limit |
| Sales staff, every brand | the staff id | `/p/<handle>`, badge, `items` 10 | own domain, no badge, no limit; an Admin can include it with `plan_grant` |
| Ajar stores and lister plans | `app.account.id` | as today | as today, two families: `store` and `lister` |

The platform fee is the same on both tiers. A lower fee on Pro is one more feature key and one line in the brand's fee function.

## Zillions: onto its present columns

Today `zil.tenants.domain_sub_*` follows a subscription that the payment provider renews itself. Keep that path for the shops that have
one, and sell only through the kit from now on. Never create a kit card subscription for a shop whose `domain_sub_id` is still running:
the provider and the tick would both charge it.

1. Settings: `price_cents` and `grace_days` from `zil.settings` `white_label` (`domain_price_cents`, `domain_grace_days`), plan key
   `pro`, limit key `products`.
2. `app.store_domain_live(t)` keeps its domain and `is_active` conditions and its present status rules, and adds
   `or app.plan_allows(t.id, 'own_domain')`. The badge and the email logo ask one function, `app.store_pro(t)`: a live present
   status `or app.plan_allows(t.id, 'no_badge')`.
3. Shops with `domain_sub_status = 'included'`: `select app.plan_grant(<an admin's id>, jsonb_build_object('subject', id, 'plan', 'pro',
   'note', 'Included before kit plans'))` for each, then set the column to null. Change
   `app.store_set` so its "include the domain" switch calls `plan_grant` and `plan_grant_end`.
4. `domainCheckoutUrl` (src/server/shop-core.ts) becomes `startPlanPurchase`. It refuses while the shop's old status is `active` or
   `past_due`. `domainStop` calls `app.plan_cancel` for a kit plan and stays as it is for an old one.
5. Zillions has no pay page yet: add `/pay/[token]` on the kit's payment form with `payLinkFacts` and `settlePayLink`, and call
   `planPaid` in the payment webhook.
6. Tick: `renewDue` beside `storeDomainPlans`. When no `domain_sub_id` is left running, delete the old functions and columns.

## CleanGuys: onto its present columns

The same shape with other names: `app.sub_site.domain_sub_*`, `app.wl_domain_live(s)`, settings `wl_domain_price_cents` and
`wl_domain_grace_days`, notices through `app.sub_tell` (put it inside `app.plan_tell`), job `job_wl_domains`, subject = the fleet id.

1. Steps 1, 2, 4 and 6 of Zillions with those names (limit key `services`). There is no `included` status to move, and `plan_grant` gives
   Admin the missing "include it" button.
2. The pay page and the webhook exist: add the `planPaid` call to both.
3. The domain check looks for the free address `<slug>.cleanguys.ca`. That name is proxied, and Cloudflare refuses a CNAME to it from
   another account (error 1014). Ask for a CNAME to `sites.cleanguys.ca` (DNS only, infra/server/dns.conf) and a TXT record with the
   company's own token, and check the TXT record: that address is the same server as every other brand's, so an A record proves nothing.
4. infra/site.caddy: add `*.cleanguys.ca { import almash_white_label }` (docs/kit/plans.md, order of the steps).

## Ajar: later, without losing anything

Ajar's `app.subscription` is where this module came from, so nothing has to move now. When it does, one migration, after the template:

1. Settings: families `store` (`store_free`, `store_domain`) and `lister` (`lister_free` and one plan per `app.lister_package`, same keys
   as today's `product`), prices and `plan_grace_days` from Ajar's settings.
2. Move the rows. Ids, prices, end dates, grace and included plans stay. Nobody is charged by the move, and a plan that is due is taken by the
   next tick. (Run against Ajar's table shape on the kit's test database.)

```sql
do $$ begin
  if exists (select 1 from app.subscription where status <> 'ended' and tried_at > now() - interval '15 minutes') then
    raise exception 'A renewal is being taken. Run this migration again in 15 minutes.'; end if;
end $$;
insert into app.plan_subscription (id, subject, family, plan, source, status, party_id, email, name, price_cents, anchor, anchor_no, periods,
    period_end, cancel_at_period_end, failed_at, grace_until, next_try_at, granted_by, note, created_at)
select s.id, s.account_id, split_part(s.product, '_', 1), s.product, case when s.granted_by is null then 'card' else 'granted' end, s.status,
    s.account_id, a.email, a.name, case when s.granted_by is null then s.price_cents else 0 end, s.period_end, 1, 1, s.period_end,
    s.cancel_at_period_end, s.failed_at,
    case when s.status = 'past_due' then s.failed_at + make_interval(days => (app.plan_config() ->> 'grace_days')::int) end,
    case when s.status = 'past_due' then now() end, s.granted_by, 'Moved from app.subscription', s.created_at
  from app.subscription s join app.account a on a.id = s.account_id where s.status <> 'ended';
update app.subscription set status = 'ended', ended_at = now(), noticed = 'moved to app.plan_subscription' where status <> 'ended';
```

3. `app.plan_live(account, product)` becomes a wrapper: `app.plan_of(p_account, split_part(p_product, '_', 1)) ->> 'key' = p_product`.
   Every caller keeps working.
4. The same release replaces the tick's `plans_due` step with `renewDue`. Its present reference and charge key are made from the calendar
   day, so a crash near midnight could charge twice; the kit's key cannot. Purchases of the past stay on the statement.
