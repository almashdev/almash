import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { CallView } from '@/components/CallView';
import { CallButton } from '@/components/PortalPhone';
import { Badge, Card, Filters, PageHead, Table, when, type Col } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Phone' };
type Thread = { id: string; number: string; name: string | null; last_at: string; businesses: string[]; marketing_opt_out: boolean; waiting: number; notes: number;
  last: { id: string; channel: string; direction: string; status: string; at: string; text_length: number | null } | null };
type Detail = { id: string; number: string; name: string | null; marketing_opt_out: boolean;
  events: Array<{ id: string; channel: string; direction: string; status: string; at: string; text_length: number | null; handled_at: string | null }>;
  notes: Array<{ id: number; business: string | null; at: string; text: string; author: string }> };
type Line = { id: string; e164: string; label: string };

// Phone (inventory 10b): one shared number, one thread per number, one list. The chips filter by the businesses that know
// the caller (or a note tagged with them); "Not tagged" is a caller no business knows yet. Calls are never tagged.
export default async function Phone({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/phone');
  const me = await call<Me>('portal_me', s.staff_id);
  const channel = ['call', 'text'].includes(sp.channel ?? '') ? sp.channel! : null;
  const [rows, counts, lines] = await Promise.all([
    call<Thread[]>('comms_inbox', s.staff_id, sp.business || null, channel, null),
    call<Record<string, number>>('comms_counts', s.staff_id),
    call<Line[]>('comms_lines', s.staff_id)
  ]);
  const name = new Map(me.businesses.map((b) => [b.slug, b.name]));
  const thread = /^[0-9a-f-]{36}$/.test(sp.thread ?? '') ? await call<Detail | null>('comms_thread', s.staff_id, sp.thread!) : null;
  const href = (o: Record<string, string>) => `/phone?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as Array<[string, string]>)}`;
  const cols: Array<Col<Thread>> = [
    { key: 'last_at', label: 'Last', render: (t) => <Link href={href({ thread: t.id })}>{when(t.last_at)}</Link> },
    { key: 'name', label: 'Who', render: (t) => <>{t.name ?? <span className="mono">{t.number}</span>}{t.marketing_opt_out && <span className="h-chip">STOP</span>}</> },
    { key: 'businesses', label: 'Known to', render: (t) => (t.businesses.length ? t.businesses.map((b) => name.get(b) ?? b).join(', ') : <span className="muted">Not tagged</span>) },
    { key: 'last', label: 'What', render: (t) => (t.last ? `${t.last.channel} ${t.last.direction === 'in' ? 'in' : 'out'}, ${t.last.status}` : '') },
    { key: 'waiting', label: 'Waiting', num: true, render: (t) => (t.waiting ? <Badge s="warn">{String(t.waiting)}</Badge> : '') },
    { key: 'notes', label: 'Notes', num: true }
  ];
  const lastCall = thread?.events.find((e) => e.channel === 'call');
  return (
    <>
      <PageHead title="Phone" purpose={lines.length ? `${lines.map((l) => `${l.label} ${l.e164}`).join(', ')}: one number for every business. Calls ring everyone; greet with your own name.` : 'No phone line is set up yet.'} />
      <Filters base="/phone" name="business" value={sp.business ?? ''} sp={sp} options={[['', `All${counts.all ? ` (${counts.all} waiting)` : ''}`],
        ...me.businesses.map((b) => [b.slug, `${b.name}${counts[b.slug] ? ` (${counts[b.slug]})` : ''}`] as [string, string]), ['none', 'Not tagged']]} />
      <Filters base="/phone" name="channel" value={sp.channel ?? ''} sp={sp} options={[['', 'Calls and texts'], ['call', 'Calls'], ['text', 'Texts']]} />
      {thread && (
        <Card title={thread.name ?? thread.number} aside={<><CallButton number={thread.number} name={thread.name} /> <Link className="btn btn--ghost btn--sm" href={href({ thread: '' })}>Close</Link></>}>
          {lastCall ? <CallView id={lastCall.id} /> : (
            <Act action="call.note" payload={{ thread: thread.id }} label="Add a note" fields={[{ name: 'text', label: 'Note', type: 'textarea', required: true },
              { name: 'business', label: 'Tag (optional)', type: 'select', options: me.businesses.map((b) => [b.slug, b.name]) }]} done="Saved." />
          )}
          <ul className="h-list small">{thread.events.map((e) => <li key={e.id}><span>{e.channel} {e.direction === 'in' ? 'in' : 'out'}, {e.status}{e.text_length ? `, ${e.text_length} characters` : ''}</span><span className="muted">{when(e.at)}</span></li>)}</ul>
        </Card>
      )}
      <Table cols={cols} rows={rows} sort={false} empty="No calls or texts." testId="phone" />
      {me.is_owner && (
        <Card title="The line">
          <Act action="line.save" label={lines.length ? 'Change the line' : 'Set up the line'} fields={[
            { name: 'id', label: 'Line id', value: lines[0]?.id ?? 'main', required: true },
            { name: 'e164', label: 'Number (+1...)', type: 'tel', value: lines[0]?.e164 ?? '', required: true },
            { name: 'label', label: 'Name', value: lines[0]?.label ?? 'Almash main line', required: true }
          ]} done="Saved." />
        </Card>
      )}
      {me.businesses.some((b) => b.is_admin) && (
        <Card title="Scripts per business">
          <p className="small muted">Shown as tabs in the call pop-up, opening on the business that knows the caller.</p>
          <div className="row">{me.businesses.filter((b) => b.is_admin).map((b) => (
            <Act key={b.slug} action="script.save" payload={{ business: b.slug }} label={`${b.name} scripts`} fields={[
              { name: 'situations', label: 'One situation per line: "Title: step; step"', type: 'textarea' },
              { name: 'faq', label: 'One question per line: "Question | Answer"', type: 'textarea' }
            ]} done="Saved." />))}
          </div>
        </Card>
      )}
    </>
  );
}
