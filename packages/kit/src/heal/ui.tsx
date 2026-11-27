// Admin > Self-healing (kit heal/): what needs you (what was tried, Resolve, Save as fix), what is being fixed, what was
// fixed this week, the fix library (Switch off, Switch on) and the server's last report. Server components with plain
// forms; the business passes the status (app.heal_status) and three server actions that call app.heal_resolve,
// app.heal_save_fix and app.heal_playbook_toggle through its door. Styled by the kit ui (pt-card, ad-card).
import { Card, PageHead, Tiles, Badge } from '../ui/ui.tsx';
import { healSections, type HealIncident, type HealStatus } from './index.ts';

type Action = (f: FormData) => void | Promise<void>;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

function Tried({ i }: { i: HealIncident }) {
  if (!i.tried.length) return <p className="small muted">Nothing tried yet.</p>;
  return <ul className="small">{i.tried.map((t, n) => <li key={n}>{when(t.at)}: {t.playbook ?? t.action} ({t.verified ? 'cleared' : t.verified === false ? 'did not clear' : t.result})</li>)}</ul>;
}

export function SelfHealing({ status, resolve, saveFix, toggle }: { status: HealStatus; resolve: Action; saveFix: Action; toggle: Action }) {
  const { needs, fixing, fixed } = healSections(status);
  const dbActions = status.actions;
  return (
    <>
      <PageHead title="Self-healing" kicker="Settings" purpose="The site fixes its own problems from this library of fixes. What it cannot fix is listed first, with what was tried. Money is never fixed automatically." />
      <Tiles items={[
        { k: 'Needs you', v: status.counts.escalated, warn: status.counts.escalated > 0 },
        { k: 'Being fixed', v: status.counts.open },
        { k: 'Fixed this week', v: status.counts.healed_7d, sub: `${status.counts.healed_by_playbook_7d} by a fix` },
        { k: 'Fixes run this week', v: status.counts.attempts_7d }
      ]} />
      <Card title="Needs you" tone={needs.length ? 'warn' : undefined} testId="heal-needs">
        {needs.length === 0 ? <p className="muted">Nothing. Every problem this week was fixed by itself or by a fix.</p> : needs.map((i) => (
          <article key={i.id} id={`incident-${i.number}`} className="pt-row">
            <p><strong>#{i.number} {i.title}</strong> {i.money ? <Badge s="money">money</Badge> : null}</p>
            <p className="small">{i.escalation_reason}</p>
            {i.detail ? <p className="small muted">{i.detail}</p> : null}
            <Tried i={i} />
            <form action={resolve} className="pt-form">
              <input type="hidden" name="incident" value={i.id} />
              <label><span>What fixed it</span><input name="note" required minLength={3} maxLength={1000} /></label>
              <button type="submit" className="btn btn--ghost">Resolve</button>
            </form>
            {i.money ? null : (
              <form action={saveFix} className="pt-form">
                <input type="hidden" name="incident" value={i.id} />
                <label><span>Fix to run next time</span>
                  <select name="action" required defaultValue="">{[<option key="" value="" disabled>Choose a fix</option>, ...dbActions.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)]}</select>
                </label>
                <button type="submit" className="btn btn--primary">Save as fix</button>
              </form>
            )}
          </article>
        ))}
      </Card>
      <Card title="Being fixed">
        {fixing.length === 0 ? <p className="muted">Nothing right now.</p> : <ul>{fixing.map((i) => <li key={i.id}>#{i.number} {i.title} <span className="small muted">({i.attempts} tried, last seen {when(i.last_seen)})</span></li>)}</ul>}
      </Card>
      <Card title="Fixed in the last 7 days">
        {fixed.length === 0 ? <p className="muted">Nothing needed fixing.</p> : <ul>{fixed.map((i) => <li key={i.id}>#{i.number} {i.title} <span className="small muted">({i.healed_by === 'playbook' ? 'by a fix' : i.healed_by === 'staff' ? `by an Admin: ${i.resolution_note ?? ''}` : 'cleared by itself'}, {when(i.healed_at)})</span></li>)}</ul>}
      </Card>
      <Card title="Fix library" id="playbooks">
        <ul>{status.playbooks.map((p) => (
          <li key={p.id} className="pt-row">
            <span>{p.title} <span className="small muted">({p.action_label}; {p.successes} fixed, {p.failures} failed{p.disabled_reason ? `; ${p.disabled_reason}` : ''})</span></span>
            <form action={toggle}>
              <input type="hidden" name="id" value={p.id} /><input type="hidden" name="enabled" value={p.enabled ? 'false' : 'true'} />
              <button type="submit" className="btn btn--quiet">{p.enabled ? 'Switch off' : 'Switch on'}</button>
            </form>
          </li>
        ))}</ul>
      </Card>
      <Card title="The server">
        {status.server.reported_at ? <p className="small">Last report {when(status.server.reported_at)}: build {status.server.web_tag ?? 'unknown'}, {status.server.web_health ?? 'health unknown'}, disk {status.server.disk_pct ?? '?'}% used, certificate {status.server.cert_days ?? '?'} days left.</p>
          : <p className="small muted">The heal agent on the server has not reported yet. Server fixes wait until it does.</p>}
        <p className="small muted">{status.note}</p>
      </Card>
    </>
  );
}
