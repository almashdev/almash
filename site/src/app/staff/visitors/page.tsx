import { LiveRefresh } from '@/components/LiveRefresh';
import { when } from '@/lib/when';
import { door, requireStaff } from '@/server/session';

interface Visit { sid: string; started_at: string; last_at: string; landing: string | null; last_path: string | null; referrer: string | null; device: string | null; pages: number; country: string | null }
function Rows({ rows, empty }: { rows: Visit[]; empty: string }) {
  return (
    <div className="scroll"><table className="cards">
      <thead><tr><th>Last seen</th><th>On page</th><th>Landed on</th><th>Came from</th><th>Device</th><th>Country</th><th>Pages</th></tr></thead>
      <tbody>
        {rows.map((v) => <tr key={v.sid}><td data-l="Last seen">{when(v.last_at)}</td><td data-l="On page">{v.last_path}</td><td data-l="Landed on">{v.landing}</td><td data-l="Came from">{v.referrer ?? 'Direct'}</td><td data-l="Device">{v.device}</td><td data-l="Country">{v.country ?? ''}</td><td data-l="Pages">{v.pages}</td></tr>)}
        {rows.length ? null : <tr><td colSpan={7} className="note">{empty}</td></tr>}
      </tbody>
    </table></div>
  );
}

// Visitors from the first-party beacon: who is on the site now and recent visits. No names, no addresses.
export default async function Visitors() {
  const s = await requireStaff('/staff/visitors');
  const v = await door<{ live: Visit[]; history: Visit[]; today: number; top_pages: Array<{ path: string; views: number }> }>(s, 'staff_read', 'visitors');
  return (
    <>
      <LiveRefresh seconds={15} />
      <h1 className="h-2">Visitors</h1>
      <div className="tiles"><div className="tile"><b>{v.live.length}</b>On the site now</div><div className="tile"><b>{v.today}</b>Visits today</div></div>
      <section className="panel"><h2>Live now</h2><Rows rows={v.live} empty="No one is on the site this minute." /></section>
      <section className="panel"><h2>Top pages, last 7 days</h2>
        {v.top_pages.length ? <table><tbody>{v.top_pages.map((p) => <tr key={p.path}><td>{p.path}</td><td>{p.views}</td></tr>)}</tbody></table> : <p className="note">No page views recorded yet.</p>}
      </section>
      <section className="panel"><h2>History</h2><Rows rows={v.history} empty="Earlier visits appear here." /></section>
    </>
  );
}
