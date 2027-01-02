import '../../../../../../packages/kit/src/live-map/live-map.css';
import { WORLD } from '../../../../../../packages/kit/src/live-map/config.ts';
import { LiveMap } from '../../../../../../packages/kit/src/live-map/LiveMap.tsx';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { doorCall, doorCatalog } from '@/lib/server/door';
import { mapParts } from '@/lib/server/live-map';
import { mergeMaps, type MapState } from '@/lib/live-map';
import { Biz, Card, Filters, PageHead } from '@/components/ui';
import { DataView } from '@/components/DataView';
import { LiveRefresh } from '@/components/LiveRefresh';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Visitors' };

// Visitors (0015 bridge, REQ-112): one map of the businesses this person belongs to, each in its colour, with a filter per business.
// A business whose own map the hub cannot read keeps its "who is on the site now" view under it, as their portal shows it.
const SAYS: Record<Exclude<MapState, 'ok'>, string> = { none: 'Not connected yet', closed: 'No map for your role', down: 'No answer just now' };
export default async function Visitors({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/visitors');
  const me = await call<Me>('portal_me', s.staff_id);
  const one = me.businesses.some((b) => b.slug === sp.business) ? sp.business! : '';
  const list = me.businesses.filter((b) => !one || b.slug === one);
  const maps = await mapParts(s.sid, s.staff_id, list), off = maps.filter((m) => m.state !== 'ok');
  const parts = await Promise.all(list.filter((b) => off.some((m) => m.brand.slug === b.slug)).map(async (b) => {
    const cat = await doorCatalog(s.sid, s.staff_id, b.slug);
    const reads = (cat.rows ?? []).filter((c) => c.area === 'visitors' && c.call.endsWith('_read') && !/history|place|score|map/.test(c.name));
    const got = await Promise.all(reads.map(async (c) => ({ c, r: await doorCall(s.sid, s.staff_id, b.slug, c.call, c.name) })));
    return { b, cat, got };
  }));
  return (
    <>
      <LiveRefresh every={30} />
      <PageHead title="Visitors" purpose="Who is on each business's site now and this week, with new leads. Each business has its colour." />
      <Filters base="/visitors" name="business" value={one} sp={sp} options={[['', 'All'], ...me.businesses.map((b) => [b.slug, <Biz key={b.slug} slug={b.slug} name={b.name} />] as [string, React.ReactNode])]} />
      {off.length < maps.length ? <LiveMap key={one || 'all'} endpoint={`/api/live-map${one ? `?business=${one}` : ''}`} initial={mergeMaps(maps)} home={WORLD} homeCountry="" /> : null}
      {off.length > 0 && <p className="small muted h-mapoff">{(['none', 'closed', 'down'] as const).filter((k) => off.some((m) => m.state === k)).map((k) => `${SAYS[k]}: ${off.filter((m) => m.state === k).map((m) => m.brand.name).join(', ')}.`).join(' ')}</p>}
      <div className="stack">
        {parts.map(({ b, cat, got }) => (
          <Card key={b.slug} id={`v-${b.slug}`} title={<Biz slug={b.slug} name={b.name} />} aside={<a className="btn btn--ghost btn--sm" href={`${b.public_url}/staff/visitors`} target="_blank" rel="noreferrer">Open in {b.name}</a>}>
            {!cat.rows ? <p className="small muted">{cat.message} Open it in {b.name}.</p>
              : !got.length ? <p className="small muted">{b.name} has no visitor view.</p>
              : got.map(({ c, r }) => (
                <section key={c.name} className="stack">
                  {got.length > 1 && <h3 className="small muted">{c.label}</h3>}
                  {r.ok ? <DataView data={r.data} base={b.public_url} /> : <p className="small muted">{r.message}</p>}
                </section>
              ))}
          </Card>
        ))}
      </div>
    </>
  );
}
