'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { cents, when } from '@/lib/ui/format';
import { chunks } from '@/lib/ui/needs';

// One queue of everything waiting for an Admin decision, from every business (0015). Each item carries its business
// badge. Desktop: j/k or the arrows move, a approves, d declines, x selects, o opens it in the business, shift+a
// approves every selected item (or every item shown when none is selected), / goes to the search. Phone: swipe right to
// approve, left to decline, tap to open the detail. A decision waits 6 seconds with an Undo before it is sent; leaving
// the page, switching app, signing out or deciding the next item sends it at once. A money item is never decided here: it opens in its business (D7).
export interface Approval {
  business: string; business_name: string; id: string; kind: string; title: string; detail: string | null; amount_cents: number | null; currency: string | null;
  money: boolean; decide: 'hub' | 'portal'; can_decide: boolean; requested_by: string | null; url: string; raised_at: string; due_at: string | null; status: string;
}
const KIND: Record<string, string> = { social_post: 'Social post', content: 'Content', review: 'Review', review_reply: 'Review reply', quote: 'Quote', application: 'Application',
  hire: 'Hire', listing: 'Listing', change: 'Change request', claim: 'Claim', id_check: 'ID check', refund: 'Refund', payout: 'Payout', commission: 'Commission',
  charge: 'Charge', expense: 'Expense', reimbursement: 'Pay back staff', booking_request: 'Booking request', bug_report: 'Bug report', other: 'Other' };
export const kindLabel = (k: string) => KIND[k] ?? k.replace(/_/g, ' ');
const SWIPE = 80, UNDO_MS = 6000;
type Decision = { items: Approval[]; approve: boolean; why: string | null };
// Kinds whose "approve" needs words of its own: a review is answered with a public reply, or hidden with a reason.
const WORDS: Record<string, { approve: string; decline: string; prompt: string; min: number }> = {
  review_reply: { approve: 'Reply', decline: 'Hide', prompt: 'Your reply (everyone can read it)', min: 10 }
};

export function ApprovalQueue({ rows, names }: { rows: Approval[]; names: Record<string, string> }) {
  const router = useRouter();
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [biz, setBiz] = useState('');
  const [kind, setKind] = useState('');
  const [focus, setFocus] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [declining, setDeclining] = useState<Approval[] | null>(null);
  const [answering, setAnswering] = useState(false);
  const [reason, setReason] = useState('');
  const dlg = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const moved = useRef(false);   // only a key moves the page: it must not jump when it opens

  const key = (r: Approval) => `${r.business}|${r.id}`;
  const shown = useMemo(() => rows.filter((r) => !gone.has(key(r)) && (!biz || r.business === biz) && (!kind || r.kind === kind)), [rows, gone, biz, kind]);
  // only what one press can decide is ever ticked: not a money item, not a review that needs a reply of its own
  const bulk = (r: Approval) => r.can_decide && !WORDS[r.kind];
  const decidable = shown.filter(bulk), chosen = decidable.filter((r) => sel.has(key(r)));
  const kinds = useMemo(() => [...new Set(rows.filter((r) => !gone.has(key(r))).map((r) => r.kind))], [rows, gone]);
  const bizCounts = useMemo(() => { const m: Record<string, number> = {}; for (const b of Object.keys(names)) if (rows.some((r) => r.business === b && !gone.has(key(r)))) m[b] = 0; for (const r of rows) if (!gone.has(key(r))) m[r.business] = (m[r.business] ?? 0) + 1; return m; }, [rows, gone, names]);

  const back = (keys: string[]) => setGone((g) => { const n = new Set(g); for (const k of keys) n.delete(k); return n; });
  const post = async (part: Approval[], approve: boolean, why: string | null) =>
    (await (await fetch('/api/approvals', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ items: part.map((x) => ({ business: x.business, id: x.id })), approve, reason: why }) })).json()) as { ok: true; data?: unknown } | { ok: false; message: string };
  // leaving: the page may be gone before an answer comes, so every part goes out at once
  const send = async ({ items, approve, why }: Decision, leaving = false) => {
    const left = new Set(items.map(key)); let done = 0; let refused = '';
    try {
      // 50 at a time, so a queue of hundreds is a few short calls, not one that runs out of time
      const parts = chunks(items, 50), all = leaving ? parts.map((part) => post(part, approve, why)) : null;
      for (const [i, part] of parts.entries()) {
        const r = await (all ? all[i]! : post(part, approve, why));
        if (!r.ok) { refused = r.message; if (part.length > 1) break; continue; }
        const res = (r.data as { results?: Array<{ business: string; id: string; ok: boolean; message?: string }> } | undefined)?.results ?? part.map((x) => ({ business: x.business, id: x.id, ok: true, message: undefined }));
        for (const x of res) if (x.ok) { left.delete(`${x.business}|${x.id}`); done++; } else refused = x.message ?? 'refused';
      }
    } catch {
      refused = 'the connection failed. Try again.';
    }
    back([...left]);
    setMsg(left.size ? { ok: false, text: items.length === 1 ? `Not done: ${refused}` : `${done} done. ${left.size} not done: ${refused}` } : { ok: true, text: `${done} ${approve ? 'approved' : 'declined'}.` });
    window.dispatchEvent(new Event('hub:badges'));
    router.refresh();
  };
  // the decision that can still be taken back
  const held = useRef<(Decision & { timer: ReturnType<typeof setTimeout> }) | null>(null);
  const [undo, setUndo] = useState<{ n: number; approve: boolean; title: string } | null>(null);
  const flush = async (leaving = false) => { const h = held.current; if (!h) return; clearTimeout(h.timer); held.current = null; setUndo(null); await send(h, leaving); };
  const latest = useRef(flush);
  useEffect(() => { latest.current = flush; });
  const run = (items: Approval[], approve: boolean, why: string | null) => {
    const hubItems = items.filter((r) => r.can_decide);
    if (!hubItems.length) return;
    void flush();
    setGone((g) => new Set([...g, ...hubItems.map(key)]));
    setSel(new Set()); setMsg(null);
    held.current = { items: hubItems, approve, why, timer: setTimeout(() => void latest.current(), UNDO_MS) };
    setUndo({ n: hubItems.length, approve, title: hubItems[0]!.title });
  };
  const takeBack = () => { const h = held.current; if (!h) return; clearTimeout(h.timer); held.current = null; setUndo(null); back(h.items.map(key)); setMsg({ ok: true, text: 'Taken back. Nothing was sent.' }); };
  useEffect(() => {
    const leaving = () => void latest.current(true);
    const hidden = () => { if (document.visibilityState === 'hidden') leaving(); };   // a phone never says that a page closes
    // the session ends with Sign out, so the decision goes first
    const out = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement;
      if (!held.current || !f.matches('[data-signout]')) return;
      e.preventDefault(); e.stopPropagation();
      void latest.current(true).finally(() => f.requestSubmit());
    };
    window.addEventListener('pagehide', leaving); document.addEventListener('visibilitychange', hidden); window.addEventListener('submit', out, true);
    return () => { window.removeEventListener('pagehide', leaving); document.removeEventListener('visibilitychange', hidden); window.removeEventListener('submit', out, true); leaving(); };
  }, []);
  const decline = (items: Approval[]) => { const d = items.filter((r) => r.can_decide); if (!d.length) return; setAnswering(false); setDeclining(d); setReason(''); dlg.current?.showModal(); };
  const approveOne = (r: Approval) => { if (WORDS[r.kind]) { setAnswering(true); setDeclining([r]); setReason(''); dlg.current?.showModal(); } else run([r], true, null); };
  const words = declining?.length === 1 ? WORDS[declining[0]!.kind] : undefined;
  const min = answering ? words?.min ?? 3 : 3;
  const approveAll = () => {
    const items = chosen.length ? chosen : decidable;
    if (items.length > 1 && !window.confirm(`Approve ${items.length} items across ${new Set(items.map((r) => r.business)).size} businesses?`)) return;
    run(items, true, null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
      const cur = shown[Math.min(focus, shown.length - 1)];
      if (e.key === 'j' || e.key === 'ArrowDown') { moved.current = true; setFocus((f) => Math.min(f + 1, shown.length - 1)); e.preventDefault(); }
      else if (e.key === 'k' || e.key === 'ArrowUp') { moved.current = true; setFocus((f) => Math.max(f - 1, 0)); e.preventDefault(); }
      else if (e.key === 'A') { approveAll(); e.preventDefault(); }
      else if (e.key === 'a' && cur) { approveOne(cur); e.preventDefault(); }
      else if (e.key === 'd' && cur) { decline([cur]); e.preventDefault(); }
      else if (e.key === 'x' && cur) { if (bulk(cur)) setSel((s) => { const n = new Set(s); if (n.has(key(cur))) n.delete(key(cur)); else n.add(key(cur)); return n; }); e.preventDefault(); }
      else if (e.key === 'o' && cur) { window.open(cur.url, '_blank', 'noopener'); e.preventDefault(); }
      else if (e.key === 'Enter' && cur) { setOpen((o) => (o === key(cur) ? null : key(cur))); e.preventDefault(); }
      else if (e.key === 'u') { takeBack(); e.preventDefault(); }
      else if (e.key === '/') { (document.getElementById('h-q') as HTMLInputElement | null)?.focus(); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => { if (moved.current) (list.current?.querySelectorAll<HTMLElement>('[data-row]')[focus])?.focus({ preventScroll: false }); }, [focus]);

  return (
    <div className="h-aq">
      <div className="h-aq__bar">
        <nav className="h-filters" aria-label="Filter by business">
          <button type="button" aria-pressed={!biz} onClick={() => setBiz('')}>All <span className="h-count">{Object.values(bizCounts).reduce((a, b) => a + b, 0)}</span></button>
          {Object.entries(bizCounts).map(([b, n]) => <button key={b} type="button" aria-pressed={biz === b} onClick={() => setBiz(biz === b ? '' : b)}>{names[b] ?? b} <span className="h-count">{n}</span></button>)}
        </nav>
        {kinds.length > 1 && (
          <nav className="h-filters" aria-label="Filter by kind">
            <button type="button" aria-pressed={!kind} onClick={() => setKind('')}>Every kind</button>
            {kinds.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? '' : k)}>{kindLabel(k)}</button>)}
          </nav>
        )}
        <div className="row h-aq__bulk">
          {decidable.length > 0 && <button className="btn btn--primary btn--sm" type="button" onClick={approveAll} data-testid="approve-all">
            {chosen.length ? `Approve ${chosen.length} selected` : `Approve all ${decidable.length}`}
          </button>}
          {chosen.length > 0 && <button className="btn btn--ghost btn--sm" type="button" onClick={() => decline(chosen)}>Decline selected</button>}
          <span className="small muted h-aq__keys">Keys: j k move, a approve, d decline, x select, o open, shift+a approve all, u undo</span>
        </div>
      </div>
      {undo && (
        <div className="h-undo" role="status" data-testid="undo">
          <span>{undo.approve ? 'Approving' : 'Declining'} {undo.n === 1 ? `"${undo.title.slice(0, 60)}"` : `${undo.n} items`}</span>
          <button type="button" className="btn btn--sm" onClick={takeBack}>Undo</button>
        </div>
      )}
      {msg && <p className={msg.ok ? 'ok-note' : 'alert'} role="status">{msg.text}</p>}
      {!shown.length ? <p className="h-empty" data-testid="approvals-empty">Nothing waits for you. New items arrive within 30 seconds.</p> : (
        <ul className="h-aq__list" ref={list} data-testid="approvals" data-guide="approval-list">
          {shown.map((r, i) => <Row key={key(r)} r={r} focused={i === focus} selected={sel.has(key(r))} expanded={open === key(r)}
            onFocus={() => setFocus(i)} onToggle={() => setSel((s) => { const n = new Set(s); if (n.has(key(r))) n.delete(key(r)); else n.add(key(r)); return n; })}
            onExpand={() => setOpen((o) => (o === key(r) ? null : key(r)))} onApprove={() => approveOne(r)} onDecline={() => decline([r])} />)}
        </ul>
      )}
      <dialog ref={dlg} className="h-dialog" aria-labelledby="aq-d" onClose={() => setDeclining(null)}>
        <h2 id="aq-d">{answering ? words?.approve ?? 'Approve' : words?.decline ?? 'Decline'} {declining && declining.length > 1 ? `${declining.length} items` : declining?.[0]?.title}</h2>
        <form className="h-form" onSubmit={(e) => { e.preventDefault(); if (reason.trim().length < min) return; dlg.current?.close(); run(declining ?? [], answering, reason.trim()); }}>
          <div className="field"><label className="label" htmlFor="aq-r">{answering ? words?.prompt : 'Reason (the business keeps it, and the person asking sees it where the business shows reasons)'}</label>
            <textarea id="aq-r" className="input" rows={3} maxLength={answering ? 1000 : 500} value={reason} onChange={(e) => setReason(e.target.value)} required autoFocus /></div>
          {reason.trim().length > 0 && reason.trim().length < min && <p className="error">Write at least {min > 3 ? 'a sentence' : 'a few words'}.</p>}
          <div className="row"><button className={`btn btn--sm ${answering ? 'btn--primary' : 'btn--danger'}`} type="submit" disabled={reason.trim().length < min} title={reason.trim().length < min ? `Write at least ${min} characters` : undefined}>{answering ? words?.approve ?? 'Approve' : words?.decline ?? 'Decline'}</button>
            <button className="btn btn--ghost btn--sm" type="button" onClick={() => dlg.current?.close()}>Cancel</button></div>
        </form>
      </dialog>
    </div>
  );
}

function Row({ r, focused, selected, expanded, onFocus, onToggle, onExpand, onApprove, onDecline }: {
  r: Approval; focused: boolean; selected: boolean; expanded: boolean;
  onFocus: () => void; onToggle: () => void; onExpand: () => void; onApprove: () => void; onDecline: () => void;
}) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swipe = r.can_decide;
  return (
    <li data-row tabIndex={-1} className={`h-aq__item${focused ? ' is-focus' : ''}${selected ? ' is-sel' : ''}`} onFocus={onFocus} data-testid="approval"
      style={dx ? { transform: `translateX(${dx}px)`, background: dx > 0 ? 'var(--green-bg)' : 'var(--red-bg)' } : undefined}
      onTouchStart={(e) => { const t = e.touches[0]!; start.current = { x: t.clientX, y: t.clientY }; }}
      onTouchMove={(e) => { if (!start.current || !swipe) return; const t = e.touches[0]!; const x = t.clientX - start.current.x; if (Math.abs(t.clientY - start.current.y) > Math.abs(x)) return; setDx(Math.max(-140, Math.min(140, x))); }}
      onTouchEnd={() => { const x = dx; setDx(0); start.current = null; if (x > SWIPE) onApprove(); else if (x < -SWIPE) onDecline(); }}>
      <div className="h-aq__main">
        {r.can_decide && !WORDS[r.kind] && <input type="checkbox" className="h-aq__check" checked={selected} onChange={onToggle} aria-label={`Select ${r.title}`} />}
        <button type="button" className="h-aq__open" onClick={onExpand} aria-expanded={expanded} data-guide="approval-open">
          <span className="h-aq__tags"><span className="h-b b-dark">{r.business_name}</span><span className="h-b">{kindLabel(r.kind)}</span>{r.money && <span className="h-b b-amber">Money</span>}</span>
          <span className="h-aq__title">{r.title}</span>
          <span className="small muted">{[r.requested_by, when(r.raised_at), r.due_at ? `due ${when(r.due_at)}` : null, r.amount_cents !== null ? cents(r.amount_cents, r.currency ?? 'CAD') : null].filter(Boolean).join(' · ')}</span>
        </button>
      </div>
      {expanded && r.detail && <p className="h-aq__detail small" data-guide="approval-detail">{r.detail}</p>}
      <div className="h-aq__acts">
        {r.can_decide ? (
          <>
            <button className="btn btn--primary btn--sm" type="button" onClick={onApprove} data-guide="approval-approve">{WORDS[r.kind]?.approve ?? 'Approve'}</button>
            <button className="btn btn--ghost btn--sm" type="button" onClick={onDecline} data-guide="approval-decline">{WORDS[r.kind]?.decline ?? 'Decline'}</button>
          </>
        ) : <span className="small muted">Decided in {r.business_name}: {r.money ? 'it moves money.' : 'it needs the document, picture or choices there.'}</span>}
        <a className="btn btn--ghost btn--sm" href={r.url} target="_blank" rel="noreferrer">Open in {r.business_name}</a>
      </div>
    </li>
  );
}
