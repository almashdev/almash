import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { Badge, PageHead, Table, when, type Col } from '@/components/ui';

import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Agents' };
type Role = { role: string; label: string; enabled: boolean; staff_id: string | null; agent: string | null; has_key: boolean; note: string | null; max_per_hour: number;
  ready: { required: number; passed: number; businesses: number; missing: string[] }; handbook_only: string[]; queued: number; done_7d: number; handed_back_7d: number; failed_7d: number };
type Item = { id: string; number: string; role: string; source: string; title: string; status: string; outcome: string | null; business: string | null; thread_id: string | null; created_at: string; asked_by: string | null };
type View = { admin: boolean; staff: Array<{ id: string; name: string }>; roles: Role[]; items: Item[] };
const STATUS: Record<string, [string, string]> = { queued: ['info', 'Waiting'], running: ['warn', 'Working'], done: ['ok', 'Done'], handed_back: ['urgent', 'Needs a person'], failed: ['urgent', 'Failed'], cancelled: ['info', 'Cancelled'] };

// Role agents (0019, REQ-067): Claude Code on the office PC, on the owner's subscription. They take what the shared Almash line
// and the site's own model could not answer, write a note and a draft reply on the thread, and hand back anything that sends
// a text, moves money or changes a setting. An agent switches on only after it passed every business's training.
export default async function Agents() {
  const s = await requireStaff('/agents');
  // the database answers only the Almash team: a person with no role yet sees words, not a crash
  const team = await call<Me>('portal_me', s.staff_id);
  if (!team.is_owner && !team.businesses.length) return <PageHead title="Agents" purpose="This opens when you have a role in a business. Ask the owner." />;
  const v = await call<View>('agent_overview', s.staff_id);
  const cols: Array<Col<Item>> = [
    { key: 'number', label: 'Item', render: (i) => i.number },
    { key: 'title', label: 'What', className: 'h-cardtitle', render: (i) => <>{i.title}{i.outcome ? <div className="small muted">{i.outcome}</div> : null}</> },
    { key: 'role', label: 'Agent', render: (i) => v.roles.find((r) => r.role === i.role)?.label ?? i.role },
    { key: 'status', label: 'Status', render: (i) => <Badge s={STATUS[i.status]?.[0] ?? 'info'}>{STATUS[i.status]?.[1] ?? i.status}</Badge> },
    { key: 'created_at', label: 'Sent', render: (i) => when(i.created_at) },
    { key: 'id', label: '', render: (i) => (
      <span className="row">
        {i.thread_id ? <Link className="btn btn--ghost btn--sm" href={`/phone?thread=${i.thread_id}`}>Open the thread</Link> : null}{' '}
        {['queued', 'running'].includes(i.status) ? <Act action="agent.cancel" payload={{ id: i.id }} label="Cancel" confirm="Cancel this item?" submitLabel="Yes, cancel it" done="Cancelled." /> : null}
        {v.admin && ['failed', 'cancelled', 'handed_back'].includes(i.status) ? <Act action="agent.cancel" payload={{ id: i.id, retry: true }} label="Retry" done="Queued again." /> : null}
      </span>) }
  ];
  return (
    <>
      <PageHead title="Agents" purpose="Agents for the shared Almash line and the hub. They work on the office PC, answer from each business's handbook, and hand anything that sends a text or moves money to a person." />
      <section aria-label="Agents">
        <Table cols={[
          { key: 'label', label: 'Agent', className: 'h-cardtitle', render: (r: Role) => <>{r.label}<div className="small muted">{r.agent ?? 'No staff account yet'}</div></> },
          { key: 'enabled', label: 'State', render: (r: Role) => <Badge s={r.enabled ? 'ok' : 'info'}>{r.enabled ? 'On' : 'Off'}</Badge> },
          { key: 'ready', label: 'Training', render: (r: Role) => (
            <>{r.ready.passed} of {r.ready.required} quizzes passed, {r.ready.businesses} businesses
              {r.handbook_only.length ? <div className="small muted">Handbook only (no quiz): {r.handbook_only.join(', ')}</div> : null}
              {r.ready.missing.length ? <div className="small muted">Not registered yet in {r.ready.missing.length > 3 ? `${r.ready.missing.length} businesses` : r.ready.missing.map((x) => team.businesses.find((b) => b.slug === x)?.name ?? x).join(', ')}</div> : null}</>) },
          { key: 'queued', label: 'Queue', render: (r: Role) => (r.queued + r.done_7d + r.handed_back_7d + r.failed_7d ? `${r.queued} waiting. In 7 days: ${r.done_7d} done, ${r.handed_back_7d} handed back, ${r.failed_7d} failed` : 'nothing in 7 days') },
          { key: 'role', label: '', render: (r: Role) => (
            <span className="row">
              {r.enabled && <Act action="agent.ask" payload={{ role: r.role }} label="Ask" fields={[{ name: 'title', label: 'What should the agent do?', required: true }, { name: 'detail', label: 'Details', type: 'textarea' }]} done="Sent." />}
              {v.admin ? (
                <>
                  <Act action="agent.set" payload={{ role: r.role }} label="Set up" fields={[
                    { name: 'agent', label: 'Its staff account', type: 'select', value: r.staff_id ?? '', options: [...v.staff.map((x) => [x.id, x.name] as [string, string])], hint: 'A hub staff account only this agent uses, with a role in each business it works for. It never signs in.' },
                    { name: 'enabled', label: 'On', type: 'bool', value: r.enabled, hint: 'Switches on only after every quiz is passed on the office PC.' },
                    { name: 'max', label: 'Most items an hour', type: 'number', value: r.max_per_hour },
                    { name: 'note', label: 'Extra note for its brief', type: 'textarea', value: r.note }]} done="Saved." />
                  {r.staff_id ? <Act action="agent.key" payload={{ role: r.role }} label={r.has_key ? 'New key' : 'Make key'} confirm="Make a new key? The old one stops working." done="Key made." /> : null}
                </>
              ) : null}
            </span>) }
        ]} rows={v.roles} rowKey={(r) => r.role} empty="No agents." testId="agent-roles" sort={false} />
      </section>
      <h2 className="h-sub">{v.admin ? 'Every item' : 'Your requests'}</h2>
      <Table cols={cols} rows={v.items} rowKey={(i) => i.id} empty={v.roles.some((r) => r.enabled) ? 'Nothing yet. Press Ask to give an agent something to do.' : 'Nothing yet. Every agent is off: one can be asked after it is switched on.'} testId="agent-items" sort={false} />
    </>
  );
}
