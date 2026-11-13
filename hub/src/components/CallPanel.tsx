'use client';
import { useState } from 'react';
import { useAct } from './useAct';

export interface Popup {
  event: { id: string; channel: string; direction: string; other_e164: string; at: string; status: string; brand: string | null; brand_source: string | null; menu_digit: number | null };
  person: { id: string; name: string | null; links: Array<{ business: string; customer_id: string; kind: string }> } | null;
  brands: Array<{ business: string; name: string; public_url: string; menu_digit: number | null; greeting: string | null; lines: string[] }>;
  history: Array<{ id: string; channel: string; direction: string; status: string; at: string; duration_s: number | null; brand: string | null }>;
  notes: Array<{ id: number; business: string; at: string; text: string; by: string }>;
}
const WHY: Record<string, string> = { menu: 'pressed the menu key', only_customer: 'customer of this brand only', last_contact: 'last contact was about it', staff: 'set by staff', outbound: 'outgoing' };
const time = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

/** The body of the pop-up (also used on the Phone page for a call picked from the list). */
export function CallPanel({ data, onChanged, onClose }: { data: Popup; onChanged: () => void; onClose?: () => void }) {
  const { pending, msg, run } = useAct();
  const [note, setNote] = useState('');
  const brand = data.brands.find((b) => b.business === data.event.brand) ?? null;
  const names = new Map(data.brands.map((b) => [b.business, b.name]));
  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <div className="h-call__who">{data.person?.name ?? 'Unknown caller'}</div>
          <div className="mono">{data.event.other_e164}</div>
        </div>
        {onClose && <button className="btn btn--ghost btn--sm" type="button" onClick={onClose}>Close</button>}
      </div>
      {data.person && data.person.links.length > 0 && (
        <p className="small">Customer of {data.person.links.map((l) => `${names.get(l.business) ?? l.business} (${l.kind})`).join(', ')}</p>
      )}
      <div>
        <p className="small muted">{brand ? `Answer as ${brand.name}${data.event.brand_source ? ` (${WHY[data.event.brand_source] ?? data.event.brand_source})` : ''}` : 'Which brand is this call for?'}</p>
        <div className="h-call__brands" role="group" aria-label="Brand">
          {data.brands.map((b) => (
            <button key={b.business} type="button" className="btn btn--sm" aria-pressed={b.business === data.event.brand} disabled={pending}
              onClick={() => run('call.brand', { event: data.event.id, business: b.business }, onChanged)}>
              {b.menu_digit !== null ? `${b.menu_digit} ` : ''}{b.name}
            </button>
          ))}
        </div>
      </div>
      {brand && (
        <div className="h-call__script" data-testid="call-script">
          <b>{brand.greeting ?? `Thanks for calling ${brand.name}.`}</b>
          {brand.lines.length > 0 && <ul>{brand.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
          <p className="small"><a href={`${brand.public_url}/staff`} target="_blank" rel="noreferrer">Open {brand.name}&apos;s portal</a></p>
        </div>
      )}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!brand || !note.trim()) return; run('call.note', { event: data.event.id, business: brand.business, text: note.trim() }, () => { setNote(''); onChanged(); }); }}>
        <label className="label" htmlFor="call-note">Note for {brand?.name ?? 'the brand (pick one first)'}</label>
        <textarea id="call-note" className="input" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} disabled={!brand} />
        <button className="btn btn--primary btn--sm" type="submit" disabled={pending || !brand || !note.trim()}>Save note</button>
      </form>
      {msg && <p className="alert" role="alert">{msg}</p>}
      {data.notes.length > 0 && (
        <div><b className="small">Notes</b><ul className="h-list small">{data.notes.map((n) => <li key={n.id}><span>{n.text}</span><span className="muted">{names.get(n.business) ?? n.business}, {n.by}, {time(n.at)}</span></li>)}</ul></div>
      )}
      {data.history.length > 0 && (
        <div><b className="small">Earlier</b><ul className="h-list small">{data.history.map((h) => <li key={h.id}><span>{h.channel} {h.direction === 'in' ? 'in' : 'out'}, {h.status}</span><span className="muted">{h.brand ? names.get(h.brand) ?? h.brand : 'no brand'}, {time(h.at)}</span></li>)}</ul></div>
      )}
    </div>
  );
}
