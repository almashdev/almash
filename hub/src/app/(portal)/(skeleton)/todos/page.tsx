import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { BulkBar, Pick } from '@/components/Bulk';
import { LiveRefresh } from '@/components/LiveRefresh';
import { SavedViews } from '@/components/SavedViews';
import { Badge, Biz, Filters, PageHead, Table, when, type Col } from '@/components/ui';
import { SNOOZE_LABEL } from '@/lib/ui/snooze';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'To-dos' };
type Todo = { business: string; business_name: string; id: string; kind: string; title: string; detail: string | null; priority: number; due_at: string | null;
  role: string | null; status: string; url: string; opened_at: string; assignee: string | null; assignee_name: string | null };

// To-dos (6.6): every business's, in urgency order; Close, Take, Give and Snooze go to the business (7.5), one at a time or
// all the ticked ones at once.
export default async function Todos({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/todos');
  const status = ['open', 'snoozed', 'done'].includes(sp.status ?? '') ? sp.status! : 'open';
  const [me, rows, team] = await Promise.all([call<Me>('portal_me', s.staff_id), call<Todo[]>('portal_todos', s.staff_id, sp.business || null, sp.role || null, sp.assignee || null, status),
    call<Record<string, Array<[string, string]>>>('portal_team', s.staff_id)]);
  const late = (t: Todo) => t.status === 'open' && !!t.due_at && Date.parse(t.due_at) < Date.now();
  const cols: Array<Col<Todo>> = [
    { key: 'pick', label: '', className: 'h-pickcell', render: (t) => (t.status === 'done' ? null : <Pick business={t.business} id={t.id} title={t.title} />) },
    { key: 'title', label: 'To-do', className: 'h-cardtitle', render: (t) => <><a href={t.url} target="_blank" rel="noreferrer">{t.title}</a>{t.detail && <div className="small muted">{t.detail}</div>}</> },
    { key: 'priority', label: 'Urgency', render: (t) => <Badge s={t.priority === 1 ? 'urgent' : t.priority === 2 ? 'warn' : 'info'}>{['', 'Urgent', 'Soon', 'Later'][t.priority]}</Badge> },
    { key: 'business_name', label: 'Business', render: (t) => <Biz slug={t.business} name={t.business_name} /> },
    { key: 'due_at', label: 'Due', render: (t) => (t.due_at ? <span className={late(t) ? 'h-late' : undefined}>{when(t.due_at)}{late(t) ? ' (late)' : ''}</span> : '') },
    { key: 'assignee_name', label: 'With', render: (t) => (t.assignee === s.staff_id ? <b>You</b> : t.assignee_name) },
    { key: 'actions', label: '', render: (t) => t.status === 'done' ? null : (
      <span className="row">
        <Act action="todo.close" payload={{ business: t.business, id: t.id }} label="Close" guide="todo-close" fields={[{ name: 'note', label: 'Note (optional)', type: 'textarea' }]} done="Closed." />
        {t.assignee !== s.staff_id && <Act action="todo.assign" payload={{ business: t.business, id: t.id, staff_id: s.staff_id }} label="Take it" done="Assigned to you." />}
        <Act action="todo.snooze" payload={{ business: t.business, id: t.id }} label="Snooze" fields={[{ name: 'for', label: 'Bring it back', type: 'select', required: true, value: 'tomorrow', options: SNOOZE_LABEL }]} done="Snoozed." />
        {(team[t.business]?.length ?? 0) > 1 && <Act action="todo.assign" payload={{ business: t.business, id: t.id }} label="Give" title={`Give "${t.title}" to`} fields={[{ name: 'staff_id', label: 'Who does it', type: 'select', required: true, value: t.assignee ?? team[t.business]![0]![0], options: team[t.business] }]} done="Given." />}
      </span>) }
  ];
  return (
    <>
      <LiveRefresh />
      <PageHead title="To-dos" purpose="Across your businesses, most urgent first. Tick several to close, take or snooze them at once." />
      <SavedViews staff={s.staff_id} path="/todos" sp={sp} />
      <Filters base="/todos" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All'], ...me.businesses.map((b) => [b.slug, b.name] as [string, string])]} />
      <Filters base="/todos" name="assignee" value={sp.assignee ?? ''} sp={sp} options={[['', 'Anyone'], ['me', 'Mine'], ['none', 'Unassigned']]} />
      <Filters base="/todos" name="status" value={sp.status ?? ''} sp={sp} options={[['', 'Open'], ['snoozed', 'Snoozed'], ['done', 'Done']]} />
      <BulkBar rows={rows.length} />
      <Table cols={cols} rows={rows} rowKey={(t) => `${t.business}:${t.id}`} sort={false} empty={status === 'open' ? 'Nothing to do here. New To-dos arrive by themselves within 30 seconds.' : status === 'snoozed' ? 'Nothing is snoozed.' : 'Nothing was closed in the last 14 days.'} testId="todos" />
      {rows.length >= 500 && <p className="small muted">The 500 most urgent are here. Choose one business to see the rest.</p>}
    </>
  );
}
