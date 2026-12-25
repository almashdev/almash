import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireOwner } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { Filters, More, PageHead, Table, label, when, type Col } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Audit' };
type A = { id: number; at: string; actor: string | null; business: string | null; action: string; target_kind: string | null; target_id: string | null; detail: Record<string, unknown> };
const WORDS: Record<string, string> = { row_insert: 'Added', row_update: 'Changed', row_delete: 'Removed', action_sent: 'Sent an action to a business', sign_in: 'Signed in', sign_out: 'Signed out', session_revoke: 'Ended a session', sso_issue: 'Opened a business' };
// what was touched, and what was done to it, in words
const KIND: Record<string, string> = { todo: 'To do', lead: 'lead', order: 'order', person_key: 'phone or email of a person', person_link: 'link to a customer', person_link_suggestion: 'suggested link', role_catalog: 'role', membership: 'access to a business',
  comms_line: 'phone line', phone_thread: 'conversation', hire_candidate: 'applicant', signing_key: 'sign-in key', service_key: 'connection key', meeting_deck: 'meeting slides', tech_update: 'update' };
const DID: Record<string, string> = { 'todo.close': 'To do closed', 'todo.assign': 'To do given to someone', 'todo.snooze': 'To do put off until later', 'lead.assign': 'Lead given to someone', 'lead.note': 'Note added to a lead', 'lead.status': 'Lead status changed', 'order.note': 'Note added to an order' };
const ASK: Array<[string, string]> = [['', 'Everything'], ['action_sent', 'Actions'], ['sign_in', 'Sign-ins'], ['sso_issue', 'Business opened'], ['row_insert', 'Added'], ['row_update', 'Changed'], ['row_delete', 'Removed']];

// Audit (owner only): the hash-chained log (10.7). "Check the chain" recomputes every hash.
export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireOwner('/audit');
  const before = /^\d+$/.test(sp.before ?? '') ? sp.before! : null;
  const action = /^[a-z_]{3,40}$/.test(sp.action ?? '') ? sp.action! : null;
  const [rows, me] = await Promise.all([call<A[]>('portal_audit', s.staff_id, before, action), call<Me>('portal_me', s.staff_id)]);
  const names = new Map(me.businesses.map((b) => [b.slug, b.name]));
  const cols: Array<Col<A>> = [
    { key: 'action', label: 'What', className: 'h-cardtitle', render: (r) => <>{WORDS[r.action] ?? label(r.action).replace(/^./, (c) => c.toUpperCase())}{r.target_kind ? <span className="muted"> {KIND[r.target_kind] ?? label(r.target_kind)}</span> : null}{typeof r.detail?.action === 'string' && <div className="small muted">{DID[r.detail.action] ?? label(r.detail.action.replace('.', ' '))}</div>}</> },
    { key: 'actor', label: 'Who', render: (r) => r.actor ?? 'The hub' }, { key: 'business', label: 'Business', render: (r) => (r.business ? names.get(r.business) ?? r.business : null) },
    { key: 'at', label: 'When', render: (r) => when(r.at) },
    { key: 'detail', label: '', render: (r) => <More label="Details"><p className="mono">{r.target_id}</p><p className="mono">{JSON.stringify(r.detail).slice(0, 600)}</p></More> }
  ];
  const last = rows.at(-1);
  return (
    <>
      <PageHead title="Audit" purpose="Every sign-in, change and action, newest first. Nothing here can be edited or removed.">
        <Act action="audit.check" label="Check the chain" done="Checked." />
      </PageHead>
      <Filters base="/audit" name="action" value={action ?? ''} options={ASK} />
      <Table cols={cols} rows={rows} sort={false} testId="audit" empty="Nothing of this kind." />
      {rows.length === 100 && last && <p><Link className="btn btn--ghost" href={`/audit?${new URLSearchParams({ ...(action ? { action } : {}), before: String(last.id) })}`}>Older</Link></p>}
    </>
  );
}
