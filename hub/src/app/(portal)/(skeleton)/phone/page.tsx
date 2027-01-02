import { stop } from '../../../../../../packages/kit/src/time/clock.ts';
import { phoneText } from '@/lib/ui/format';
import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { scriptText } from '@/lib/phone/script-text';
import type { BrandScripts } from '../../../../../../packages/kit/src/comms/calls.ts';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { CallView } from '@/components/CallView';
import { MissedCalls, type MissedSettings } from '@/components/MissedCalls';
import { PhoneThread, type ThreadDetail } from '@/components/PhoneThread';
import { CallButton } from '@/components/PortalPhone';
import { WhatsappCard, type WhatsappSettings } from '@/components/WhatsappCard';
import { whatsappKeys } from '@/lib/server/send-text';
import { Badge, Card, Filters, PageHead, Table, when, type Col } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Phone' };
type Thread = { id: string; number: string; name: string | null; last_at: string; businesses: string[]; marketing_opt_out: boolean; waiting: number; notes: number;
  last: { id: string; channel: string; direction: string; status: string; at: string; text_length: number | null; body: string | null } | null };
type Line = { id: string; e164: string; label: string };
type QuoStatus = { webhook: boolean; webhook_at: string | null; line_state: 'no_key' | 'held' | 'other_account' | 'key_refused' | null; key_at: string | null; checked_at: string | null; scan_done: boolean; last_run_at: string | null; last_run: { ok?: boolean; error?: string | null; skipped?: string } | null;
  contacts: number; waiting: number; failing: number } | null;

// Phone (inventory 10b, 0018): one shared number, one thread per number, one list. The chips filter by the businesses the
// caller is filed under (their records hold the number, or staff filed them) or a note is tagged with; "Unassigned" is a
// caller no business knows yet. A thread shows every call and text with what was said, and staff reply from it.
export default async function Phone({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/phone');
  const me = await call<Me>('portal_me', s.staff_id);
  const channel = ['call', 'text'].includes(sp.channel ?? '') ? sp.channel! : null;
  const [scripts, rows, counts, lines, onLine, quo, missed, wa] = await Promise.all([
    call<Record<string, BrandScripts>>('comms_scripts', s.staff_id),
    call<Thread[]>('comms_inbox', s.staff_id, sp.business || null, channel, null),
    call<Record<string, number>>('comms_counts', s.staff_id),
    call<Line[]>('comms_lines', s.staff_id),
    call<string[]>('comms_line_businesses', s.staff_id),
    me.is_owner ? call<QuoStatus>('quo_status', s.staff_id) : Promise.resolve(null),
    call<MissedSettings | null>('missed_call_settings', s.staff_id),
    me.is_owner ? call<WhatsappSettings | null>('whatsapp_get', s.staff_id) : Promise.resolve(null)
  ]);
  const lineBiz = me.businesses.filter((b) => onLine.includes(b.slug));
  const name = new Map(lineBiz.map((b) => [b.slug, b.name]));
  const thread = /^[0-9a-f-]{36}$/.test(sp.thread ?? '') ? await call<ThreadDetail | null>('comms_thread', s.staff_id, sp.thread!) : null;
  const href = (o: Record<string, string>) => `/phone?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as Array<[string, string]>)}`;
  const cols: Array<Col<Thread>> = [
    { key: 'last_at', label: 'Last', className: 'h-cardtitle', render: (t) => <Link href={href({ thread: t.id })}>{when(t.last_at)}</Link> },
    { key: 'name', label: 'Who', render: (t) => <>{t.name ?? <span className="mono">{phoneText(t.number)}</span>}{t.marketing_opt_out && <span className="h-chip">STOP</span>}</> },
    { key: 'businesses', label: 'Filed under', render: (t) => (t.businesses.length ? t.businesses.map((b) => name.get(b) ?? b).join(', ') : <span className="h-chip h-chip--amber">Unassigned</span>) },
    { key: 'last', label: 'What', render: (t) => (t.last ? <>{t.last.channel} {t.last.direction === 'in' ? 'in' : 'out'}, {t.last.status}{t.last.body ? <div className="small muted">{t.last.body}</div> : null}</> : '') },
    { key: 'waiting', label: 'Waiting', num: true, render: (t) => (t.waiting ? <Badge s="warn">{String(t.waiting)}</Badge> : '') },
    { key: 'notes', label: 'Notes', num: true, render: (t) => t.notes || null }
  ];
  const lastCall = thread?.events.find((e) => e.channel === 'call');
  return (
    <>
      <PageHead title="Phone" purpose={lines.length ? `${lines.map((l) => `${l.label} ${phoneText(l.e164)}`).join(', ')}: one number for every business. Calls ring everyone; greet with your own name.` : 'No phone line is set up yet.'} />
      <Filters base="/phone" name="business" value={sp.business ?? ''} sp={sp} options={[['', `All${counts.all ? ` (${counts.all} waiting)` : ''}`],
        ...lineBiz.map((b) => [b.slug, `${b.name}${counts[b.slug] ? ` (${counts[b.slug]})` : ''}`] as [string, string]), ['none', 'Unassigned']]} />
      <Filters base="/phone" name="channel" value={sp.channel ?? ''} sp={sp} options={[['', 'Calls and texts'], ['call', 'Calls'], ['text', 'Texts']]} />
      {thread && (
        <Card title={thread.name ?? phoneText(thread.number)} aside={<><CallButton number={thread.number} name={thread.name} /> <Link className="btn btn--ghost btn--sm" href={href({ thread: '' })}>Close</Link></>}>
          {lastCall ? <CallView id={lastCall.id} /> : <>
            {/* a thread with a call shows its notes with the call; one with only texts shows them here */}
            {thread.notes.length > 0 && <ul className="h-list small" aria-label="Notes" data-testid="thread-notes">{thread.notes.map((n) => <li key={n.id}><span>{n.text}</span><span className="muted">{n.author}{n.business ? `, ${name.get(n.business) ?? n.business}` : ''}, {when(n.at)}</span></li>)}</ul>}
            <Act action="call.note" payload={{ thread: thread.id }} label="Add a note" fields={[{ name: 'text', label: 'Note', type: 'textarea', required: true },
              { name: 'business', label: 'Tag (optional)', type: 'select', options: lineBiz.map((b) => [b.slug, b.name]) }]} done="Saved." /></>}
          <PhoneThread t={thread} businesses={lineBiz.map((b) => [b.slug, b.name])} signer={s.name.trim().split(/\s+/)[0] ?? s.name} />
        </Card>
      )}
      <Table cols={cols} rows={rows} sort={false} empty="No calls or texts." testId="phone" />
      {missed && <MissedCalls m={missed} owner={me.is_owner} />}
      {me.is_owner && (
        <Card id="line" title="The line">
          <div className="row" style={{ marginBottom: 'var(--s3)' }}>
            <span className="small">{quo?.line_state === 'other_account' ? 'The Quo key belongs to another Quo account: it does not hold our number, so the hub uses it for nothing. Paste a key of the Almash workspace.' : quo?.line_state === 'key_refused' ? 'Quo refused the key. Paste a new one.' : quo?.line_state !== 'no_key' && quo?.webhook ? `Quo connected${stop(`${quo.webhook_at ? ` ${when(quo.webhook_at)}` : ''}${quo.checked_at ? `, checked ${when(quo.checked_at)}` : ''}`)}` : 'Quo is not connected yet. Add the Quo key and it connects at once.'}
              {quo?.key_at && ` Key saved ${stop(when(quo.key_at))}`}
              {quo && ` Quo contacts: ${quo.contacts} saved, ${quo.waiting} waiting${quo.failing ? `, ${quo.failing} failing` : ''}.`}
              {quo?.last_run?.error ? ` Last run: ${quo.last_run.error}` : ''}</span>
            <Act action="quo.connect" label={quo?.webhook ? 'Connect Quo again' : 'Connect Quo'} done="Done." />
            <Act action="quo.key" label={quo?.key_at ? 'Change the Quo key' : 'Add the Quo key'} submitLabel="Save" fields={[{ name: 'key', label: 'Quo key', type: 'password', required: true, hint: 'In Quo, the Almash workspace: Settings, API, make a key. It is checked, kept sealed and never shown again.' }]} />
            {quo?.key_at && <Act action="quo.key_remove" label="Remove key" variant="danger" confirm="Texts stop going out and contacts are no longer saved in Quo until a new key is pasted." done="The key is removed." />}
          </div>
          <Act action="line.save" label={lines.length ? 'Change the line' : 'Set up the line'} submitLabel="Save" fields={[
            { name: 'id', label: 'Line id', value: lines[0]?.id ?? 'main', required: true },
            { name: 'e164', label: 'Number', type: 'tel', value: lines[0]?.e164 ?? '', required: true },
            { name: 'label', label: 'Name', value: lines[0]?.label ?? 'Almash main line', required: true }
          ]} done="Saved." />
        </Card>
      )}
      {wa && <WhatsappCard w={wa} keys={whatsappKeys()} />}
      {lineBiz.some((b) => b.is_admin) && (
        <Card title="Scripts per business">
          <p className="small muted">Shown as tabs in the call pop-up, opening on the business that knows the caller.</p>
          <div className="row">{lineBiz.filter((b) => b.is_admin).map((b) => (
            <Act key={b.slug} action="script.save" payload={{ business: b.slug }} label={`${b.name} scripts`} submitLabel="Save" fields={[
              { name: 'situations', label: 'One situation per line: "Title: step; step"', type: 'textarea', value: scriptText(scripts[b.slug]).situations },
              { name: 'faq', label: 'One question per line: "Question | Answer"', type: 'textarea', value: scriptText(scripts[b.slug]).faq }
            ]} done="Saved." />))}
          </div>
        </Card>
      )}
    </>
  );
}
