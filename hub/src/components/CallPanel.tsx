'use client';
import { phoneText } from '@/lib/ui/format';
import { useState, type HTMLAttributes } from 'react';
import Link from 'next/link';
import { useAct } from './useAct';
import { convert } from './Act';
import { dayClockTo } from '../../../packages/kit/src/time/clock.ts';
import { tagLabel } from '../../../packages/kit/src/comms/brand.ts';
import { callState, callTimer, callerTitle, companyBeside, faqSearch, greetingFor, itemsView, notesView, recordTabs, scriptTabs, tagChoice } from '../../../packages/kit/src/comms/calls.ts';
import { NOTE_MAX, type PopupData } from '@/lib/phone/types';

// the kit clock: the same words on the server and in every browser (no hydration mismatch, CarmaCars Release 46)
const time = (iso: string | number) => dayClockTo(iso);

const RESULTS: ReadonlyArray<[string, string]> = [['spoke', 'Spoke'], ['no_answer', 'No answer'], ['left_message', 'Left a message'], ['call_back', 'Call back'], ['wrong_number', 'Wrong number']];

/** The call pop-up's body, the call helper (inventory 10b, kit comms; CarmaCars features/caller CallHelper): the caller as
 *  one person across the businesses on the line, the greeting with the staff member's own name (no business name, no
 *  recording notice), each business's record (default: the match), the last calls and texts with what was said (0018),
 * the box for what came of it: result, note, next step and call-back (0055; in view without scrolling), and
 *  script tabs with a quick-answer search. The name opens the caller's profile; the header drags the pop-up. */
export function CallPanel({ data, onChanged, onClose, handle }: { data: PopupData; onChanged: () => void; onClose?: () => void; handle?: HTMLAttributes<HTMLElement> }) {
  const { call: c, brands, scripts } = data;
  const { pending, msg, run } = useAct();
  const [chosen, setChosen] = useState<string | null>(null);
  const [tab, setTab] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [result, setResult] = useState('');
  const [next, setNext] = useState('');
  const [at, setAt] = useState('');
  const filled = !!(note.trim() || result || next.trim() || at);
  const [q, setQ] = useState('');
  const tag = tagChoice(c, brands);
  const [noteTag, setNoteTag] = useState<string | null>(tag.suggested);
  const records = recordTabs(c, brands, chosen);
  const active = records.find((r) => r.active)?.record ?? null;
  const company = companyBeside(c, active);
  const tabs = scriptTabs(brands, scripts, c.match.tagged, tab);
  const shownTab = tabs.find((t) => t.active);
  const items = itemsView(c, brands);
  return (
    <div className="stack">
      <div className="row" {...handle} style={{ justifyContent: 'space-between', ...handle?.style }}>
        <div>
          <div className="h-call__who">{c.match.mode === 'none' ? callerTitle(c) : <Link href={`/people?q=${encodeURIComponent(c.number)}`} data-testid="caller-profile">{callerTitle(c)}</Link>}{company && <span data-testid="caller-company">, {company}</span>}</div>
          <div className="small"><span className="mono">{phoneText(c.number)}</span> · {data.outgoing ? 'Your call, ' : ''}{callState(c)}{c.live ? ` ${callTimer(c, Date.now())}` : ''} · {c.past.calls} calls, {c.past.texts} texts before</div>
        </div>
        {onClose && <button className="btn btn--ghost btn--sm" type="button" onClick={onClose}>Close</button>}
      </div>
      <p className="h-call__script"><b>Say:</b> {greetingFor(c, data.staff)}</p>
      {data.follow_up && <p className="small" data-testid="call-open-follow"><b>Open:</b> {data.follow_up.title}{data.follow_up.next_step ? `: ${data.follow_up.next_step}` : ''}{data.follow_up.at ? `, ${time(data.follow_up.at)}` : ''}{data.follow_up.who ? ` (${data.follow_up.who})` : ''}</p>}
      {data.filed.length > 0 && <p className="small muted">Filed by staff under {data.filed.map((b) => tagLabel(brands, b)).join(', ')}.</p>}
      {c.match.mode === 'none' ? <p className="small muted">New caller: no business knows this number yet. Tag the note, lead or job with one tap.</p> : (
        <div>
          {records.length > 1 && (
            <div className="h-call__brands" role="tablist" aria-label="Their record in each business">
              {records.map((r) => <button key={r.record.brand} type="button" role="tab" className="btn btn--sm" aria-pressed={r.active} aria-selected={r.active} onClick={() => setChosen(r.record.brand)}>{r.label}</button>)}
            </div>
          )}
          {active && (
            <div className="small">
              <b>{tagLabel(brands, active.brand)}</b>{active.name ? `: ${active.name}` : ''}{data.links[active.brand] && <> · <a href={`${data.links[active.brand]}/staff`} target="_blank" rel="noreferrer">Open their record</a></>}
              <ul className="h-list">{items.filter((i) => i.brand === active.brand).slice(0, 6).map((i) => <li key={`${i.kind}:${i.id}`}><span>{i.kind} {i.label}</span><span className="muted">{i.status}{i.open ? '' : ' (closed)'}</span></li>)}</ul>
            </div>
          )}
        </div>
      )}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!filled) return;
        run('call.follow', { thread: c.thread_id, event: c.id, business: noteTag, text: note.trim() || null, result: result || null, next_step: next.trim() || null, callback_at: convert({ name: 'at', label: '', type: 'datetime' }, at).v ?? null },
          () => { setNote(''); setResult(''); setNext(''); setAt(''); onChanged(); }); }}>
        <div className="h-call__brands" role="group" aria-label="Result of the call">
          {RESULTS.map(([v, l]) => <button key={v} type="button" className="btn btn--sm" aria-pressed={result === v} onClick={() => setResult(result === v ? '' : v)}>{l}</button>)}
        </div>
        <label className="label" htmlFor="call-note">Note</label>
        <textarea id="call-note" className="input" rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="row">
          <span><label className="label" htmlFor="call-next">Next step</label><input id="call-next" className="input" maxLength={200} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="off" /></span>
          <span><label className="label" htmlFor="call-at">Call back</label><input id="call-at" type="datetime-local" className="input" value={at} onChange={(e) => setAt(e.target.value)} /></span>
        </div>
        <div className="h-call__brands" role="group" aria-label="Tag the note">
          {tag.options.map((o) => <button key={o.id ?? 'none'} type="button" className="btn btn--sm" aria-pressed={noteTag === o.id} onClick={() => setNoteTag(o.id)}>{o.label}</button>)}
        </div>
        <button className="btn btn--primary btn--sm" type="submit" disabled={pending || !filled} title={pending ? 'One moment: this is still working.' : !filled ? 'Pick a result or write a note first.' : undefined} data-testid="call-save">Save</button>
      </form>
      {msg && <p className="alert" role="alert">{msg}</p>}
      {c.match.unreachable.length > 0 && <p className="small muted">Not answering now: {c.match.unreachable.map((b) => tagLabel(brands, b)).join(', ')}.</p>}
      {tabs.length > 0 && (
        <div className="h-call__script">
          <div className="h-call__brands" role="tablist" aria-label="Scripts">{tabs.map((t) => <button key={t.id} type="button" role="tab" className="btn btn--sm" aria-pressed={t.active} aria-selected={t.active} onClick={() => setTab(t.id)}>{t.label}</button>)}</div>
          {shownTab?.scripts.situations.map((s) => <details key={s.code}><summary>{s.title}</summary><ul>{s.steps.map((x, i) => <li key={i}>{x}</li>)}</ul></details>)}
          {shownTab && shownTab.scripts.faq.length > 0 && (() => {
            const found = faqSearch(shownTab.scripts.faq, q);
            return (
              <div>
                <label className="label" htmlFor="call-faq">Search the quick answers</label>
                <input id="call-faq" type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example: price, hours, cancel" autoComplete="off" />
                <p className="vh" role="status">{q.trim().length > 1 ? `${found.length} quick answers` : ''}</p>
                {q.trim().length > 1 && (found.length
                  ? <ul className="h-list small">{found.map((f) => <li key={f.code}><span><b>{f.q}</b><br />{f.a}</span></li>)}</ul>
                  : <p className="small muted">No quick answer for that. Try another word, or ask an Admin.</p>)}
              </div>);
          })()}
        </div>
      )}
      {data.recent.length > 0 && (
        <details open={c.live}>
          <summary className="small"><b>Last calls and texts</b></summary>
          <ul className="h-list small">{data.recent.map((r) => (
            <li key={r.id}><span>{r.channel === 'text' ? (r.direction === 'in' ? 'Them: ' : 'Us: ') : `Call ${r.direction === 'in' ? 'in' : 'out'}, ${r.status}. `}
              {r.body ?? r.summary.join(' ') ?? ''}{r.voicemail_text ? ` Voicemail: ${r.voicemail_text}` : ''}</span><span className="muted">{time(r.at)}</span></li>))}</ul>
        </details>
      )}
      {c.notes.length > 0 && (
        <div><b className="small">Notes</b><ul className="h-list small">{notesView(c, brands).map((n) => (
          <li key={n.id}><span>{n.body}</span><span className="muted">{n.label_brand}, {n.author}, {time(n.at)}
            {n.brand === null && <> · <select className="input" style={{ width: 'auto', minHeight: 28, padding: 2 }} aria-label="Tag this note" defaultValue="" disabled={pending}
              onChange={(e) => e.target.value && run('note.tag', { note: Number(n.id), business: e.target.value }, onChanged)}>
              <option value="">Tag</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></>}</span></li>))}</ul></div>
      )}
    </div>
  );
}
