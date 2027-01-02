'use client';
import { useState } from 'react';
import { useAct } from './useAct';

// A staff reply from a thread (0018): sent from the shared line, signed with the sender's first name and, when a business
// is picked, that business's name. One key per message, so pressing Send twice sends it once.
export function PhoneReply({ thread, businesses, suggested, signer, whatsapp, wroteThere }: { thread: string; businesses: Array<[string, string]>; suggested: string | null; signer: string; whatsapp: 'open' | 'template' | null; wroteThere: boolean }) {
  const { pending, msg, run } = useAct();
  const [text, setText] = useState('');
  const [biz, setBiz] = useState(suggested ?? '');
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [onWa, setOnWa] = useState(false);
  const [sent, setSent] = useState(false);
  const name = businesses.find(([s]) => s === biz)?.[1];
  const there = whatsapp === 'open' && wroteThere;      // they wrote there last: the answer goes there by itself
  const most = onWa && whatsapp === 'template' ? 850 : 1200;
  const missing = !text.trim() ? 'Write the text first.' : text.length > most ? `Keep it under ${most === 850 ? '850' : '1,200'} characters.` : null;
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (missing || pending) return;
      run('phone.reply', { thread, key, text: text.trim(), business: biz || null, ...(onWa && whatsapp && !there ? { by: 'whatsapp' } : {}) }, () => { setText(''); setKey(crypto.randomUUID()); setSent(true); }); }}>
      <div className="field">
        <label className="label" htmlFor={`reply-${thread}`}>{there || onWa ? 'Reply on WhatsApp' : 'Reply by text'}</label>
        <textarea id={`reply-${thread}`} className="input" rows={3} maxLength={1200} value={text} onChange={(e) => { setText(e.target.value); setSent(false); }} />
        <p className="hint small muted">Signed &quot;- {signer}{name ? `, ${name}` : ''}&quot;. Sent from the shared line.</p>
      </div>
      <div className="row">
        <label className="label vh" htmlFor={`reply-biz-${thread}`}>Send as</label>
        <select id={`reply-biz-${thread}`} className="input" style={{ width: 'auto' }} value={biz} onChange={(e) => setBiz(e.target.value)}>
          <option value="">Your name only</option>
          {businesses.map(([s, n]) => <option key={s} value={s}>{n}</option>)}
        </select>
        {whatsapp && !there && <label className="check"><input type="checkbox" checked={onWa} onChange={(e) => setOnWa(e.target.checked)} /> On WhatsApp</label>}
        <button className="btn btn--primary btn--sm" type="submit" disabled={pending || !!missing} title={pending ? 'One moment: this is still sending.' : missing ?? undefined}>Send</button>
        {missing && text.length > 0 && <span className="small muted">{missing}</span>}
        {sent && !msg && <span className="small" role="status">Sent.</span>}
      </div>
      {msg && <p className="alert" role="alert">{msg}</p>}
    </form>
  );
}
