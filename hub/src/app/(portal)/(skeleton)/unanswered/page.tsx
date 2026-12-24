import { phoneText } from '@/lib/ui/format';
import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Badge, Biz, Card, PageHead, Table, Tiles, type Col } from '@/components/ui';
import { LiveRefresh } from '@/components/LiveRefresh';

export const metadata = { title: 'Unanswered' };
type Row = { business: string; business_name: string; id: string; title: string; url: string; minutes: number; severity?: string; priority?: number };
type Line = { id: string; number: string; name: string | null; channel: string; status: string; minutes: number };
type R = { limits: { line: number; approval: number; alert: number; todo: number }; line: Line[]; approvals: Row[]; alerts: Row[]; todos: Row[] };

const wait = (m: number) => (m >= 2880 ? `${Math.floor(m / 1440)} days` : m >= 120 ? `${Math.floor(m / 60)} hours` : `${m} minutes`);
const count = (n: number) => (n >= 100 ? '100+' : n);   // each list shows at most 100, oldest first
const limit = (m: number) => (m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`);

// Unanswered and not opened (the CarmaCars desk): a text or missed call nobody handled, an approval nobody decided,
// an alert nobody saw, a To do nobody took. Each list shows only what waited past its limit (setting unanswered.minutes).
export default async function Unanswered() {
  const s = await requireStaff('/unanswered');
  const r = await call<R>('portal_unanswered', s.staff_id);
  const item = (kind: string): Array<Col<Row>> => [
    { key: 'title', label: kind, className: 'h-cardtitle', render: (x) => <a href={x.url} target="_blank" rel="noreferrer">{x.title}</a> },
    { key: 'business_name', label: 'Business', render: (x) => <Biz slug={x.business} name={x.business_name} /> },
    { key: 'minutes', label: 'Waiting', render: (x) => wait(x.minutes) }
  ];
  const lineCols: Array<Col<Line>> = [
    { key: 'name', label: 'Who', className: 'h-cardtitle', render: (t) => <Link href={`/phone?thread=${t.id}`}>{t.name ?? phoneText(t.number)}</Link> },
    { key: 'channel', label: 'What', render: (t) => (t.channel === 'call' ? 'Missed call' : 'Text') },
    { key: 'minutes', label: 'Waiting', render: (t) => wait(t.minutes) }
  ];
  const alertCols: Array<Col<Row>> = [...item('Alert'), { key: 'severity', label: 'Level', render: (x) => <Badge s={x.severity ?? 'info'} /> }];
  const total = r.line.length + r.approvals.length + r.alerts.length + r.todos.length;
  return (
    <>
      <LiveRefresh />
      <PageHead title="Unanswered" purpose="What has waited too long: texts and missed calls, approvals, alerts nobody opened, and To-dos nobody took. Oldest first." />
      <Tiles items={[
        { k: 'Texts and calls', v: count(r.line.length), sub: `over ${limit(r.limits.line)}`, href: '#line', warn: r.line.length > 0 },
        { k: 'Approvals', v: count(r.approvals.length), sub: `over ${limit(r.limits.approval)}`, href: '#approvals', warn: r.approvals.length > 0 },
        { k: 'Alerts not seen', v: count(r.alerts.length), sub: `over ${limit(r.limits.alert)}`, href: '#alerts', warn: r.alerts.length > 0 },
        { k: 'To-dos nobody took', v: count(r.todos.length), sub: `over ${limit(r.limits.todo)}`, href: '#todos', warn: r.todos.length > 0 }
      ]} />
      {total === 0 && <p className="h-empty">Nothing is waiting too long. Well done.</p>}
      <Card title="Texts and missed calls" id="line"><Table cols={lineCols} rows={r.line} sort={false} empty="No one is waiting for a reply." testId="un-line" /></Card>
      <Card title="Approvals" id="approvals"><Table cols={item('Approval')} rows={r.approvals} rowKey={(x) => `${x.business}:${x.id}`} sort={false} empty="No approval is waiting." testId="un-approvals" /></Card>
      <Card title="Alerts not seen" id="alerts"><Table cols={alertCols} rows={r.alerts} rowKey={(x) => `${x.business}:${x.id}`} sort={false} empty="Every alert was seen." testId="un-alerts" /></Card>
      <Card title="To-dos nobody took" id="todos"><Table cols={item('To-do')} rows={r.todos} rowKey={(x) => `${x.business}:${x.id}`} sort={false} empty="Every To-do has someone." testId="un-todos" /></Card>
    </>
  );
}
