import { call } from '@/lib/db/repo';
import { env } from '@/lib/server/env';
import { requireOwner } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { Badge, Card, More, PageHead, Table, ago, label, when, type Col } from '@/components/ui';

import Link from 'next/link';
import type { Me } from '@/app/(portal)/layout';
import { deviceName } from '@/lib/ui/device';

export const metadata = { title: 'Staff' };
type M = { business: string; role: string; role_label: string; functions: string[]; status: string; version: number };
type S = { id: string; name: string; email: string; phone: string | null; status: string; is_owner: boolean; enrolled: boolean; locked: boolean; created_at: string;
  last_seen_at: string | null; open_sessions: number; recovery_left: number; memberships: M[]; details: { home_address: string | null; pay_method: string | null; pay_email: string | null; missing: string[] } };
type Calls = { rings_phone: boolean; on_line: boolean; calls: Array<{ started_at: string; outcome: string; answered_on: string | null; rang_seconds: number }> };
type Sess = { id: string; aal: string; created_at: string; last_seen_at: string; expires_at: string; user_agent: string | null; revoked_at: string | null; revoke_reason: string | null };

// Staff (owner only, 6.6): invite, grant a role per business, end, suspend, reset the second factor, see sessions.
// Every change is pushed to the businesses at once (6.5); a missed push is caught by their 5-minute check.
export default async function Staff({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireOwner('/staff');
  const [staff, roles] = await Promise.all([call<S[]>('portal_staff', s.staff_id), call<Array<{ business: string; role: string; label: string; functions: string[] }>>('portal_roles', s.staff_id)]);
  const isId = (v: string | undefined) => /^[0-9a-f-]{36}$/.test(v ?? '');
  const one = isId(sp.who) ? staff.find((x) => x.id === sp.who) : undefined;
  const calls = one ? await call<Calls>('staff_calls', s.staff_id, one.id) : null;
  const who = isId(sp.sessions) ? staff.find((x) => x.id === sp.sessions) : undefined;
  const sessions = who ? await call<Sess[]>('portal_sessions', s.staff_id, who.id) : [];
  const names = new Map((await call<Me>('portal_me', s.staff_id)).businesses.map((b) => [b.slug, b.name]));
  const name = (slug: string) => names.get(slug) ?? slug, active = (x: S) => x.memberships.filter((m) => m.status === 'active');
  const roleOptions = roles.map((r) => [`${r.business}:${r.role}`, `${name(r.business)}: ${r.label}`] as [string, string]);
  const cols: Array<Col<S>> = [
    { key: 'name', label: 'Name', className: 'h-cardtitle', render: (x) => <><b>{x.name}</b>{x.is_owner && <> <Badge s="live">Owner</Badge></>}<div className="small muted">{x.email}</div></> },
    { key: 'status', label: 'Status', render: (x) => <><Badge s={x.status} />{!x.enrolled && <div className="small muted">No authenticator yet</div>}{x.locked && <div className="small">Locked (wrong passwords)</div>}</> },
    { key: 'memberships', label: 'Roles', render: (x) => (
      <span>{active(x).map((m) => `${name(m.business)}: ${m.role_label}${m.functions.length ? ` (${m.functions.join(', ')})` : ''}`).join('. ') || (x.is_owner ? 'Every business' : <span className="muted">None yet: they can sign in and see nothing</span>)}</span>) },
    { key: 'details', label: 'Details', render: (x) => <span className="small">{[x.phone, x.details.home_address, x.details.pay_email && `Pay by ${x.details.pay_method === 'wise' ? 'Wise' : 'e-Transfer'} to ${x.details.pay_email}`].filter(Boolean).map((t) => <span key={String(t)}>{t}<br /></span>)}
      {x.details.missing.length > 0 && <span className="muted">Missing: {x.details.missing.map((m) => m.replace(/^your /, '').replace('where your pay goes', 'pay details')).join(', ')}</span>}</span> },
    { key: 'last_seen_at', label: 'Last active', render: (x) => (x.last_seen_at ? `${ago(x.last_seen_at)} ago` : 'never') },
    { key: 'actions', label: '', render: (x) => x.is_owner ? null : (
      <More label="Manage" testId={`manage-${x.email}`}><span className="row">
        <Act action="staff.grant" payload={{ staff: x.id }} label="Give a role" fields={[{ name: 'pick', label: 'Business and role', type: 'select', required: true, options: roleOptions },
          { name: 'functions', label: 'Functions inside the role (optional, comma separated)', type: 'list' }]} done="Granted." />
        {x.status === 'suspended' || x.status === 'ended'
          ? <Act action="staff.status" payload={{ staff: x.id, status: 'active' }} label="Reactivate" done="Reactivated." />
          : <Act action="staff.status" payload={{ staff: x.id, status: 'suspended' }} label="Suspend" variant="danger" confirm={`Suspend ${x.name}? Every session in every business ends now.`} done="Suspended." />}
        {x.enrolled && <Act action="staff.reset2fa" payload={{ staff: x.id }} label="Reset authenticator" confirm={`Reset ${x.name}'s authenticator? Their sessions end; they set it up again at next sign-in.`} done="Reset." />}
        <Link className="btn btn--ghost btn--sm" href={`/staff?who=${x.id}#who`}>Phone and calls</Link>
        <Link className="btn btn--ghost btn--sm" href={`/staff?sessions=${x.id}#sessions`}>Signed in on {x.open_sessions}</Link>
        {active(x).map((m) => <Act key={m.business} action="staff.end" payload={{ staff: x.id, business: m.business }} label={`End ${name(m.business)}`} confirm={`End ${x.name}'s access to ${name(m.business)}? Their session there ends now.`} variant="danger" done="Ended." />)}
      </span></More>) }
  ];
  return (
    <>
      <PageHead title="Staff" purpose="One sign-in for every business; one role per business.">
        <Act action="staff.invite" label="Invite" variant="primary" fields={[{ name: 'name', label: 'Name', required: true }, { name: 'email', label: 'Email', type: 'email', required: true }, { name: 'phone', label: 'Phone (+1...)', type: 'tel' }]} done="Invited." />
      </PageHead>
      <Table cols={cols} rows={staff} defaultSort="az" testId="staff" />
      {one && calls && (
        <Card id="who" title={`${one.name}: phone and calls`} aside={<Link className="btn btn--ghost btn--sm" href="/staff">Close</Link>}>
          <div className="row"><span>{one.phone ?? 'No mobile number'}</span>
            {['active', 'invited'].includes(one.status) && <Act action="staff.phone" payload={{ staff: one.id }} label={one.phone ? 'Change the number' : 'Add a number'} submitLabel="Save and email them" variant="primary" testId="staff-phone"
              fields={[{ name: 'phone', label: 'New mobile number', type: 'tel', required: true }, { name: 'reason', label: 'Why', required: true, hint: 'They read this in the email.' }]} done="Saved." />}</div>
          {calls.on_line && <p className="small">A call to them rings their portal, then {calls.rings_phone ? 'this phone: they press 1 to take it' : 'the no-answer message (a Canada or US mobile number is needed to ring a phone)'}. To use it, point a Twilio number at <span className="mono" style={{ overflowWrap: 'anywhere' }}>{`${env.publicUrl()}/api/webhooks/twilio/incoming?person=${one.id}`}</span></p>}
          {calls.calls.length > 0 && <ul className="h-list small" aria-label="Last calls to them">{calls.calls.map((c) => <li key={c.started_at}><span>{when(c.started_at)}</span><span className="muted">{c.outcome === 'answered' ? `Answered on the ${c.answered_on}` : c.outcome === 'hung_up' ? 'The caller hung up' : c.outcome === 'ringing' ? 'Ringing' : c.rang_seconds < 5 ? 'Missed: nothing rang' : 'Missed'}</span></li>)}</ul>}
        </Card>
      )}
      {who && (
        <Card id="sessions" title={`Where ${who.name} is signed in`}>
          <ul className="h-list small">{sessions.map((x) => <li key={x.id}><span>{deviceName(x.user_agent)}, since {when(x.created_at)}{x.aal === 'aal2' ? '' : ', waiting for the second step'}{x.revoked_at ? `, ended ${when(x.revoked_at)} (${label(x.revoke_reason)})` : `, last seen ${ago(x.last_seen_at)} ago`}</span>
            {!x.revoked_at && <Act action="session.revoke" payload={{ session: x.id }} label="End session" variant="danger" done="Ended." />}</li>)}</ul>
        </Card>
      )}
    </>
  );
}
