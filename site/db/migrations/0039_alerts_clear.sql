-- 0039_alerts_clear: a bug report in the hub's Inbox opens that report (REQ-156). See docs/changes/site-0039.md.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- the site has one page for bug reports; ?id= opens one
select pg_temp.patch_fn('app.bug_report_approvals()'::regprocedure, $o$'/admin/bug-reports/' || b.id$o$, $n$'/staff/bug-reports?id=' || b.id$n$);

update app.schema_marker set version = 39, applied_at = now();
