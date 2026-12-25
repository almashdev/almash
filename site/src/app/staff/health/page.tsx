import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { when } from '@/lib/when';
import { door, requireStaff } from '@/server/session';

interface Health { jobs: Array<{ name: string; fails: number; last_ok_at: string | null; last_run_at: string | null; last_error: string | null; last_ms: number | null }>;
  alerts: Array<{ code: string; severity: string; title: string; detail: string | null; raised_at: string; cleared_at: string | null }>;
  careers: { last_ok_at: string | null; last_try_at: string | null; last_error: string | null }; outbox: { queued: number; sent_today: number; failed: number }; schema: number }
// Site health: the scheduled jobs, the alerts they raised, the email queue and the schema this build was made for.
export default async function HealthPage() {
  const s = await requireStaff('/staff/health');
  const h = await door<Health>(s, 'staff_read', 'health');
  return (
    <>
      <h1 className="h-2">Health</h1>
      <div className="tiles">
        <div className="tile"><b>{SCHEMA_MARKER}</b>Site schema (database: {String(h.schema).padStart(4, '0')})</div>
        <div className="tile"><b>{h.outbox.queued}</b>Emails waiting</div><div className="tile"><b>{h.outbox.sent_today}</b>Emails sent today</div><div className="tile"><b>{h.outbox.failed}</b>Emails failed</div>
      </div>
      <section className="panel"><h2>Scheduled jobs</h2>
        <table className="cards"><thead><tr><th>Job</th><th>Last run</th><th>Last good run</th><th>Failures in a row</th><th>Last error</th></tr></thead>
          <tbody>{h.jobs.map((j) => <tr key={j.name}><td data-l="Job">{j.name}</td><td data-l="Last run">{when(j.last_run_at)}</td><td data-l="Last good run">{when(j.last_ok_at)}</td><td data-l="Failures in a row">{j.fails}</td><td data-l="Last error">{j.last_error ?? ''}</td></tr>)}
            {h.jobs.length ? null : <tr><td colSpan={5} className="note">No job has run yet. The first run starts a few seconds after the server does.</td></tr>}</tbody></table>
      </section>
      <section className="panel"><h2>Careers feed from the hub</h2>
        <p>Last good sync: {when(h.careers.last_ok_at) || 'never'}<br />Last try: {when(h.careers.last_try_at) || 'never'}{h.careers.last_error ? <><br />Last problem: {h.careers.last_error}</> : null}</p>
      </section>
      <section className="panel"><h2>Alerts</h2>
        <table className="cards"><thead><tr><th>Raised</th><th>Alert</th><th>Detail</th><th>Cleared</th></tr></thead>
          <tbody>{h.alerts.map((a) => <tr key={a.code}><td data-l="Raised">{when(a.raised_at)}</td><td data-l="Alert"><span><span className={`chip${a.cleared_at ? '' : ' chip--urgent'}`}>{a.severity}</span> {a.title}</span></td><td data-l="Detail">{a.detail}</td><td data-l="Cleared">{when(a.cleared_at)}</td></tr>)}
            {h.alerts.length ? null : <tr><td colSpan={4} className="note">No alerts.</td></tr>}</tbody></table>
      </section>
    </>
  );
}
