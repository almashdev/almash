import { stop } from '../../../../../packages/kit/src/time/clock.ts';
import Link from 'next/link';
import { gscConfig } from '@/integrations/search';
import { when } from '@/lib/when';
import { door, requireStaff } from '@/server/session';
import { disconnectGsc } from '../actions';

interface Seo { link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null
    clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null; inspected_last: number }
  vault: boolean
  pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>
  queries: Array<{ query: string; page: string; clicks: number; impressions: number; position: number | null }>
  coverage: Record<string, number>; not_indexed: Array<{ path: string; state: string; inspected_at: string }>
  rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null; queries: Array<{ query: string }> }> }
const pct = (n: number | null) => (n === null ? '' : `${(n * 100).toFixed(1)}%`);
const pos = (n: number | null) => (n === null ? '' : Number(n).toFixed(1));
const BUCKET: Record<string, string> = { indexed: 'Indexed', crawled: 'Crawled, not indexed', discovered: 'Found, not crawled', unknown: 'Unknown to Google', other: 'Other' };

// SEO for staff: Search Console figures (read once a day by the site itself), index coverage and the pages worth writing again.
// Every role reads it; an Admin connects and disconnects Google.
export default async function SeoPage({ searchParams }: { searchParams: Promise<{ gsc?: string; problem?: string }> }) {
  const [s, q] = await Promise.all([requireStaff('/staff/seo'), searchParams]);
  const d = await door<Seo>(s, 'staff_read', 'seo');
  const admin = s.session.role === 'admin';
  const keys = !!gscConfig().keys;
  const connected = d.link.status === 'connected';
  return (
    <>
      <h1 className="h-2">SEO</h1>
      {q.gsc === 'ok' && <p role="status">Google Search Console is connected. The first figures arrive within a day.</p>}
      {q.gsc && q.gsc !== 'ok' && <p role="alert">{q.gsc === 'scope' ? 'Google did not get permission to read Search Console. Connect again and leave the Search Console box ticked.' : q.gsc === 'vault' ? 'The token could not be stored. The database vault is not available.' : 'Google did not finish the connection. Try again.'}</p>}
      {q.problem && <p role="alert">{q.problem}</p>}
      <section className="panel"><h2>Google Search Console</h2>
        {connected ? (
          <>
            <div className="tiles">
              <div className="tile"><b>{d.link.clicks.toLocaleString('en-CA')}</b>Clicks</div><div className="tile"><b>{d.link.impressions.toLocaleString('en-CA')}</b>Shown</div>
              <div className="tile"><b>{pct(d.link.ctr) || '0%'}</b>Click rate</div><div className="tile"><b>{pos(d.link.position) || 'none'}</b>Average position</div>
            </div>
            <p>{d.link.property ?? 'Property not picked yet'}, connected as {d.link.account_email ?? 'a Google account'}. {d.link.last_sync_at ? `Last read ${when(d.link.last_sync_at)}, for ${d.link.window_start} to ${d.link.window_end}.` : 'Not read yet: the first read happens within an hour.'} {d.link.sitemap_at ? `Sitemap sent ${stop(when(d.link.sitemap_at))}` : ''}</p>
            {d.link.last_error && <p role="alert">{d.link.last_error}</p>}
            {admin && <form action={disconnectGsc}><button type="submit" className="btn btn--quiet">Disconnect Google</button></form>}
          </>
        ) : (
          <>
            <p>{d.link.status === 'error' ? 'Google no longer accepts the connection. Connect again.' : 'Not connected. Once connected, the site reads clicks, searches and index coverage once a day and sends the sitemap.'}</p>
            {d.link.last_error && <p role="alert">{d.link.last_error}</p>}
            {admin && keys && d.vault && <form action="/staff/seo/connect" method="post"><button type="submit" className="btn">Connect Google Search Console</button></form>}
            {admin && !keys && <p>Owner step: add the Google client id and secret to the server. The Connect button appears here after that.</p>}
            {admin && keys && !d.vault && <p>The database vault is not available here, so the token cannot be stored. It is available on the Almash server.</p>}
            {!admin && <p>An Admin connects Google.</p>}
          </>)}
      </section>
      {connected && (
        <>
          <section className="panel"><h2>Index coverage</h2>
            {Object.keys(d.coverage).length === 0 ? <p>No page inspected yet. A few pages are inspected each day.</p> : <p>{Object.entries(d.coverage).map(([b, n]) => `${n} ${BUCKET[b] ?? b}`).join(', ')}.</p>}
            {d.not_indexed.length > 0 && <table className="cards"><thead><tr><th>Page</th><th>Google says</th><th>Checked</th></tr></thead><tbody>{d.not_indexed.map((p) => <tr key={p.path}><td data-l="Page"><Link href={p.path}>{p.path}</Link></td><td data-l="Google says">{p.state}</td><td data-l="Checked">{when(p.inspected_at)}</td></tr>)}</tbody></table>}
          </section>
          <section className="panel"><h2>Top pages</h2>{d.pages.length === 0 ? <p>No figures yet.</p> : <table className="cards"><thead><tr><th>Page</th><th>Clicks</th><th>Shown</th><th>Click rate</th><th>Position</th></tr></thead><tbody>{d.pages.map((p) => <tr key={p.path}><td data-l="Page"><Link href={p.path}>{p.path}</Link></td><td data-l="Clicks">{p.clicks}</td><td data-l="Shown">{p.impressions}</td><td data-l="Click rate">{pct(p.ctr)}</td><td data-l="Position">{pos(p.position)}</td></tr>)}</tbody></table>}</section>
          <section className="panel"><h2>Top searches</h2>{d.queries.length === 0 ? <p>No figures yet.</p> : <table className="cards"><thead><tr><th>Search</th><th>Page</th><th>Clicks</th><th>Shown</th><th>Position</th></tr></thead><tbody>{d.queries.map((p, i) => <tr key={i}><td data-l="Search">{p.query}</td><td data-l="Page">{p.page}</td><td data-l="Clicks">{p.clicks}</td><td data-l="Shown">{p.impressions}</td><td data-l="Position">{pos(p.position)}</td></tr>)}</tbody></table>}</section>
          <section className="panel"><h2>Pages worth writing again</h2>{d.rewrite.length === 0 ? <p>None right now. A page lands here when it ranks at position 8 to 20, or is shown often and rarely clicked.</p> : <table className="cards"><thead><tr><th>Page</th><th>Why</th><th>Shown</th><th>Searches</th></tr></thead><tbody>{d.rewrite.map((p) => <tr key={p.path}><td data-l="Page"><Link href={p.path}>{p.path}</Link></td><td data-l="Why">{p.reason === 'position' ? 'Close to page one' : 'Shown, rarely clicked'}</td><td data-l="Shown">{p.impressions}</td><td data-l="Searches">{p.queries.map((x) => x.query).join(', ')}</td></tr>)}</tbody></table>}</section>
        </>)}
    </>
  );
}
