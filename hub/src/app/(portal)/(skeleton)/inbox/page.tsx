import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { ApprovalQueue, type Approval } from '@/components/ApprovalQueue';
import { Badge, Filters, PageHead, Search, Table, Tabs, when, type Col } from '@/components/ui';

export const metadata = { title: 'Inbox' };
type Q = { rows: Approval[]; by_business: Record<string, number>; by_kind: Record<string, number>; names: Record<string, string> };
type W = { type: 'todo' | 'alert'; business: string; business_name: string; id: string; title: string; detail: string | null; rank: number; due_at: string | null;
  url: string; at: string; mine: boolean; assignee_name: string | null; severity: string | null; seen: boolean | null };

// The one Admin inbox (0015): every business's approvals in one queue, and every business's To dos and alerts in one
// list. Read from the hub's 30-second copies, so the page is fast whatever a business is doing; decisions go to the
// business, which decides by its own rules.
export default async function Inbox({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/inbox');
  const tab = sp.tab === 'work' ? 'work' : 'approvals';
  const [q, b, work] = await Promise.all([
    call<Q>('portal_approvals', s.staff_id, null, null, 'pending'),
    call<{ approvals: number; work: number; unseen_alerts: number }>('portal_badges', s.staff_id),
    tab === 'work' ? call<W[]>('portal_work', s.staff_id, sp.business || null) : Promise.resolve([] as W[])
  ]);
  const cols: Array<Col<W>> = [
    { key: 'rank', label: 'Urgency', render: (w) => w.type === 'alert' ? <Badge s={w.severity ?? 'info'}>{w.severity === 'urgent' ? 'Urgent alert' : 'Alert'}</Badge>
      : <Badge s={w.rank === 1 ? 'urgent' : w.rank === 2 ? 'warn' : 'info'}>{['', 'Urgent', 'Soon', 'Later'][w.rank]}</Badge> },
    { key: 'business_name', label: 'Business', render: (w) => <span className="h-b b-dark">{w.business_name}</span> },
    { key: 'title', label: 'What', render: (w) => <><a href={w.url} target="_blank" rel="noreferrer">{w.title}</a>{w.detail && <div className="small muted">{w.detail}</div>}</> },
    { key: 'due_at', label: 'Due', render: (w) => (w.due_at ? when(w.due_at) : when(w.at)) },
    { key: 'assignee_name', label: 'With' },
    { key: 'actions', label: '', render: (w) => w.type === 'todo' ? (
      <span className="row">
        <Act action="todo.close" payload={{ business: w.business, id: w.id }} label="Close" fields={[{ name: 'note', label: 'Note (optional)', type: 'textarea' }]} done="Closed." />
        {!w.mine && <Act action="todo.assign" payload={{ business: w.business, id: w.id, staff_id: s.staff_id }} label="Take it" done="Yours." />}
      </span>) : !w.seen ? <Act action="alerts.seen" payload={{ business: w.business, id: w.id }} label="Seen" done="Marked seen." /> : null }
  ];
  return (
    <>
      <PageHead title="Inbox" purpose="Everything waiting for you across every business, in one place. Decisions go to the business and are recorded there.">
        <Search action="/people" placeholder="Find a customer in any business" />
      </PageHead>
      <Tabs current={`/inbox${tab === 'work' ? '?tab=work' : ''}`} items={[['/inbox', 'Approvals', b.approvals], ['/inbox?tab=work', 'To dos and alerts', b.work + b.unseen_alerts]]} />
      {tab === 'approvals'
        ? <ApprovalQueue rows={q.rows} names={q.names} />
        : <>
            <Filters base="/inbox" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All'], ...Object.entries(q.names).map(([k, v]) => [k, v] as [string, string])]} />
            <Table cols={cols} rows={work} rowKey={(w) => `${w.type}:${w.business}:${w.id}`} sort={false} empty="Nothing open. Well done." testId="work" />
          </>}
    </>
  );
}
