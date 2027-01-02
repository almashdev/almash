import { phoneText } from '@/lib/ui/format';
import { Act } from './Act';
import { PhoneReply } from './PhoneReply';
import { when } from './ui';

// One caller's thread on the Phone page (0018): every call and text with what was said, recordings, the transcript, Quo's
// summary and voicemail; the businesses it is filed under (an unknown caller is filed with one tap); the contact's name;
// and the reply box. Recordings open from Quo in a new tab (the page loads no outside media).
export type ThreadEvent = { id: string; channel: string; via?: 'sms' | 'whatsapp'; direction: string; status: string; at: string; text_length: number | null; handled_at: string | null;
  body: string | null; media: Array<{ url: string; type: string | null }>; error_code: string | null; duration: number | null;
  recordings: Array<{ id: string | null; url: string; duration: number | null }>; transcript: Array<{ who: 'us' | 'them'; text: string }>;
  summary: string[]; next_steps: string[]; voicemail_text: string | null; voicemail_url: string | null;
  missed?: { status: 'waiting' | 'working' | 'held' | 'done'; urgent: boolean; no_text: string | null; text: 'approved' | 'sent' | 'failed' | null; told: string[] } | null;
  step?: { status: 'waiting' | 'working' | 'done'; took: 'business' | 'leads' | null; business: string | null; why: string | null } | null };
export type NoAuto = 'supplier' | 'staff' | 'blocked' | 'other';
export const NO_AUTO: Array<[NoAuto, string]> = [['supplier', 'Supplier'], ['staff', 'Staff'], ['blocked', 'Blocked number (staff are not alerted either)'], ['other', 'Another reason']];
export type ThreadDetail = { id: string; number: string; name: string | null; contact_name: string | null; no_auto: NoAuto | null; marketing_opt_out: boolean; quo_contact: boolean; /** how a message could go by WhatsApp now (0067) */ whatsapp?: 'open' | 'template' | null;
  matches: Array<{ business: string; customer_id: string | null; source: 'directory' | 'lookup' | 'staff' }>;
  events: ThreadEvent[]; notes: Array<{ id: number; business: string | null; at: string; text: string; author: string }> };

const mins = (s: number | null) => (s === null ? '' : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`);
const callWords = (e: ThreadEvent) => `${e.direction === 'in' ? 'Call in' : 'Call out'}: ${e.status}${e.duration ? `, ${mins(e.duration)}` : ''}`;
/** What the hub did by itself about a missed call (0037). */
function missedWords(m: NonNullable<ThreadEvent['missed']>): string {
  const told = m.told.length ? `Told at once: ${m.told.join(', ')}. ` : m.urgent ? 'Marked urgent. ' : '';
  if (m.status === 'waiting' || m.status === 'working') return `${told}Waiting a moment for the voicemail.`;
  if (m.status === 'held') return `${told}The automatic text waits for the morning.`;
  if (m.text) return `${told}${m.text === 'sent' ? 'Automatic text sent.' : m.text === 'failed' ? 'The automatic text did not go out: call back.' : 'Automatic text on its way.'}`;
  return `${told}No automatic text: ${m.no_text ?? 'none was needed'}.`;
}

/** Who does what was agreed in an answered call (0064). */
function stepWords(s: NonNullable<ThreadEvent['step']>): string {
  if (s.took) return `${s.took === 'leads' ? 'The leads agent' : `The ${s.business} agent`} has what was agreed in this call.`;
  return s.status === 'done' ? `No agent took this call: ${s.why}.` : `What was agreed goes to an agent${s.why ? ` later: ${s.why}` : ' a few minutes after the call'}.`;
}

export function PhoneThread({ t, businesses, signer }: { t: ThreadDetail; businesses: Array<[string, string]>; signer: string }) {
  const name = new Map(businesses);
  const filed = new Set(t.matches.map((m) => m.business));
  const suggested = t.matches[0]?.business ?? null;
  return (
    <div className="stack" data-testid="phone-thread">
      <div>
        <p className="small"><span className="mono">{phoneText(t.number)}</span>{t.marketing_opt_out && <span className="h-chip"> STOP</span>}{t.quo_contact && <span className="h-chip"> Quo contact</span>}</p>
        <p className="small">{t.matches.length ? <>Filed under {t.matches.map((m) => `${name.get(m.business) ?? m.business}${m.source === 'staff' ? ' (filed by staff)' : ''}`).join(', ')}</>
          : <span className="h-chip h-chip--amber">Unassigned lead</span>}</p>
        <div className="row">
          {businesses.filter(([s]) => !filed.has(s)).map(([s, n]) => <Act key={s} action="phone.file" payload={{ thread: t.id, business: s, on: true }} label={`File under ${n}`} done="Filed." />)}
          {t.matches.filter((m) => m.source === 'staff').map((m) => <Act key={m.business} action="phone.file" payload={{ thread: t.id, business: m.business, on: false }} label={`Unfile ${name.get(m.business) ?? m.business}`} done="Removed." />)}
          <Act action="phone.name" payload={{ thread: t.id }} label={t.contact_name ? 'Rename' : 'Name this contact'} fields={[{ name: 'name', label: 'Name (empty: the business records\' name)', value: t.contact_name ?? '' }]} done="Saved." />
          {t.no_auto ? <Act action="phone.no_auto" payload={{ thread: t.id, on: false }} label="Allow automatic texts" done="Allowed." />
            : <Act action="phone.no_auto" payload={{ thread: t.id, on: true }} label="Never text automatically" fields={[{ name: 'reason', label: 'Why', type: 'select', options: NO_AUTO, required: true }]} submitLabel="Save" done="Saved." />}
        </div>
      </div>
      <PhoneReply thread={t.id} businesses={businesses} suggested={suggested} signer={signer}
        whatsapp={t.whatsapp ?? null} wroteThere={t.events.find((e) => e.channel === 'text' && e.direction === 'in')?.via === 'whatsapp'} />
      <ul className="h-list small" aria-label="Calls and texts, newest first">{t.events.map((e) => (
        <li key={e.id} className={e.channel === 'text' ? `h-msg h-msg--${e.direction}` : undefined}>
          <div style={{ flex: '1 1 260px' }}>
            {e.channel === 'text'
              ? <><b>{e.direction === 'in' ? 'Them' : 'Us'}</b>{e.via === 'whatsapp' && <span className="h-chip"> WhatsApp</span>}{e.status === 'failed' ? <span className="h-chip h-chip--amber"> not delivered{e.error_code ? ` (${e.error_code})` : ''}</span> : null}
                  <p className="h-msg__body">{e.body ?? (e.text_length ? `(${e.text_length} characters, from before texts were kept)` : '')}</p>
                  {e.media.map((m, i) => <a key={i} href={m.url} target="_blank" rel="noreferrer noopener">Picture {i + 1}</a>)}</>
              : <><b>{callWords(e)}</b>
                  {e.summary.length > 0 && <p>{e.summary.join(' ')}</p>}
                  {e.next_steps.length > 0 && <p className="muted">Next: {e.next_steps.join(' ')}</p>}
                  {e.voicemail_text && <p>Voicemail: {e.voicemail_text}</p>}
                  {e.missed && <p className="muted" data-testid="missed-note">{missedWords(e.missed)}</p>}
                  {e.step && <p className="muted" data-testid="step-note">{stepWords(e.step)}</p>}
                  <span className="row">
                    {e.recordings.map((r, i) => <a key={r.id ?? i} href={r.url} target="_blank" rel="noreferrer noopener">Recording{e.recordings.length > 1 ? ` ${i + 1}` : ''}{r.duration ? ` (${mins(r.duration)})` : ''}</a>)}
                    {e.voicemail_url && <a href={e.voicemail_url} target="_blank" rel="noreferrer noopener">Voicemail audio</a>}
                  </span>
                  {e.transcript.length > 0 && <details><summary>Transcript</summary><ul className="h-list">{e.transcript.map((d, i) => <li key={i}><span><b>{d.who === 'us' ? 'Us' : 'Them'}:</b> {d.text}</span></li>)}</ul></details>}</>}
          </div>
          <span className="muted">{when(e.at)}</span>
        </li>))}</ul>
    </div>
  );
}
