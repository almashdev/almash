-- 0032 a business client's company on the shared line (REQ-112; the idea of CarmaCars REQ-1264 to REQ-1266: a company is a
-- saved contact and its active work opens when it calls). A business that stores a company on its customer sends it as `company`
-- in GET /customers/lookup. The hub keeps it on the match, the call pop-up shows it beside the caller's name, and the Quo contact
-- puts the client's company first with the Almash business behind it: "Example Property Ltd (CleanGuys)".
-- docs/changes/hub-0032.md. Test: hub/db/tests/29_caller_company.sql.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table hub.phone_thread_match add column company text check (length(btrim(company)) between 1 and 120);

-- the live lookup's answer replaces it, a removed company included; a business that does not send one leaves it empty
select pg_temp.patch_fn('app.comms_match_save(uuid,uuid,text[],jsonb)'::regprocedure,
  $o$(thread_id, business, customer_id, source)
  select p_thread, r ->> 'business', r ->> 'customer_id', 'lookup' from$o$,
  $n$(thread_id, business, customer_id, source, company)
  select p_thread, r ->> 'business', r ->> 'customer_id', 'lookup', nullif(btrim(left(btrim(r ->> 'company'), 120)), '') from$n$);
select pg_temp.patch_fn('app.comms_match_save(uuid,uuid,text[],jsonb)'::regprocedure,
  $o$set customer_id = excluded.customer_id, source = 'lookup',$o$, $n$set customer_id = excluded.customer_id, company = excluded.company, source = 'lookup',$n$);

-- the pop-up's last known match, for a business that does not answer the live lookup
select pg_temp.patch_fn('app.call_popup(uuid,uuid)'::regprocedure,
  $o$'customer_id', m.customer_id, 'source', m.source)$o$, $n$'customer_id', m.customer_id, 'company', m.company, 'source', m.source)$n$);

-- Quo's company text: each client company with the businesses that hold it, then the businesses that know only a person. A caller
-- with no company keeps the text of 0018. The company is cut to 80 characters so the business name always fits behind it.
select pg_temp.patch_fn('app._quo_person(uuid)'::regprocedure,
  $o$b as (select string_agg(distinct bz.name, ', ' order by bz.name) as names, bool_or(m.source <> 'staff') as known
          from hub.phone_thread_match m join hub.business bz on bz.slug = m.business where m.thread_id = p_thread and app._line_biz(m.business))$o$,
  $n$c as (select btrim(left(m.company, 80)) as company, string_agg(distinct bz.name, ', ' order by bz.name) as names, bool_or(m.source <> 'staff') as known
          from hub.phone_thread_match m join hub.business bz on bz.slug = m.business where m.thread_id = p_thread and app._line_biz(m.business) group by 1),
  b as (select string_agg(case when c.company is null then c.names else c.company || ' (' || c.names || ')' end, ', ' order by c.company nulls last) as names,
          bool_or(c.known) as known from c)$n$);
create trigger quo_dirty_company after update of company on hub.phone_thread_match for each row
  when (old.company is distinct from new.company) execute function app._quo_dirty_match();
