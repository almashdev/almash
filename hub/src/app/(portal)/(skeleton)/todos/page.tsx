import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { Badge, Filters, PageHead, Table, when, type Col } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'To-dos' };
type Todo = { business: string; business_name: string; id: string; kind: string; title: string; detail: string | null; priority: number; due_at: string | null;
  role: string | null; status: string; url: string; opened_at: string; assignee: string | null; assignee_name: string | null };

// To-dos (6.6): every business's, in urgency order; Close, Assign and Snooze go to the business (7.5).
export default async function Todos({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/todos');
  const me = await call<Me>('portal_me', s.staff_id);
  const status = ['open', 'snoozed', 'done'].includes(sp.status ?? '') ? sp.status! : 'open';
  const rows = await call<Todo[]>('portal_todos', s.staff_id, sp.business || null, sp.role || null, sp.assignee || null, status);
  const cols: Array<Col<Todo>> = [
    { key: 'priority', label: 'Urgency', render: (t) => <Badge s={t.priority === 1 ? 'urgent' : t.priority === 2 ? 'warn' : 'info'}>{['', 'Urgent', 'Soon', 'Later'][t.priority]}</Badge> },
    { key: 'business_name', label: 'Business' },
    { key: 'title', label: 'To-do', render: (t) => <><a href={t.url} target="_blank" rel="noreferrer">{t.title}</a>{t.detail && <div className="small muted">{t.detail}</div>}</> },
    { key: 'due_at', label: 'Due', render: (t) => (t.due_at ? when(t.due_at) : '') },
    { key: 'assignee_name', label: 'Assigned' },
    { key: 'actions', label: '', render: (t) => t.status === 'done' ? null : (
      <span className="row">
        <Act action="todo.close" payload={{ business: t.business, id: t.id }} label="Close" guide="todo-close" fields={[{ name: 'note', label: 'Note (optional)', type: 'textarea' }]} done="Closed." />
        <Act action="todo.assign" payload={{ business: t.business, id: t.id, staff_id: s.staff_id }} label="Take it" done="Assigned to you." />
        <Act action="todo.snooze" payload={{ business: t.business, id: t.id }} label="Snooze" fields={[{ name: 'until', label: 'Until (at most 7 days)', type: 'datetime', required: true }]} done="Snoozed." />
      </span>) }
  ];
  return (
    <>
      <PageHead title="To-dos" purpose="Across your businesses, most urgent first. Actions are sent to the business and recorded there." />
      <Filters base="/todos" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All'], ...me.businesses.map((b) => [b.slug, b.name] as [string, string])]} />
      <Filters base="/todos" name="assignee" value={sp.assignee ?? ''} sp={sp} options={[['', 'Anyone'], ['me', 'Mine'], ['none', 'Unassigned']]} />
      <Filters base="/todos" name="status" value={sp.status ?? ''} sp={sp} options={[['', 'Open'], ['snoozed', 'Snoozed'], ['done', 'Done']]} />
      <Table cols={cols} rows={rows} rowKey={(t) => `${t.business}:${t.id}`} sort={false} empty="Nothing to do here." testId="todos" />
    </>
  );
}
