'use client';
import { useCallback, useEffect, useState } from 'react';
import { AskCard, sendAsk } from './AskCard.tsx';
import { askHead, askInAddress, askOutcome, countWords, NO_ASK, type AskCountData, type AskList } from './model.ts';

// The page an alert about a question opens (?q=<id>), for Admins and staff, and the list of what is open. An Admin also sees how often the agents ask.
export function AskPage({ endpoint = '/api/staff/ask', home, count = false, every = 15_000 }: { endpoint?: string; /** where "Back to the start" goes: /admin or /staff */ home: string; /** the count of questions: for an Admin */ count?: boolean; every?: number }) {
  const [list, setList] = useState<AskList | null>(null), [id, setId] = useState<string | null>(null), [n, setN] = useState<AskCountData | null>(null), [error, setError] = useState('');
  const load = useCallback(async () => {
    const r = await sendAsk(endpoint, { action: 'read', what: 'list' });
    if (r.ok) { setList(r.data as AskList); setError(''); } else setError(r.error ?? 'The questions could not be read.');
  }, [endpoint]);
  useEffect(() => {
    const read = () => setId(askInAddress(window.location.search));
    read(); void load();
    if (count) void sendAsk(endpoint, { action: 'read', what: 'count' }).then((r) => { if (r.ok) setN(r.data as AskCountData); });
    const t = setInterval(() => { if (!document.hidden) void load(); }, every);
    window.addEventListener('popstate', read);
    return () => { clearInterval(t); window.removeEventListener('popstate', read); };
  }, [load, endpoint, count, every]);
  const go = (to: string) => { window.history.pushState(null, '', `?q=${to}`); setId(to); window.scrollTo(0, 0); };
  if (!list) return <div className="ask" data-testid="ask-wait"><p className="ask__small" role={error ? 'alert' : 'status'}>{error || 'One moment…'}</p></div>;
  const open = (list ?? NO_ASK).questions.filter((x) => (x.status ?? 'open') === 'open'), it = open.find((x) => x.id === id), rest = open.filter((x) => x.id !== it?.id);
  return (
    <div className="ask-page">
      {it ? <AskCard key={it.id} q={it} list={list} endpoint={endpoint} onSaid={() => void load()} /> : (
        <div className="ask" data-testid="ask-none">
          <h1 className="ask__title">{id ? 'This one is settled' : open.length ? 'The agents need an answer' : 'No agent needs you now'}</h1>
          {id && <p>{askOutcome(list.questions, id, 0)}</p>}
          {!open.length && <p className="ask__row"><a className="ask-b ask-b--small" href={home}>Back to the start</a></p>}
        </div>)}
      {rest.length > 0 && <section aria-label="Open questions"><h2 className="ask__h2">{it ? 'Also open' : 'Open questions'}</h2>
        <ul className="ask-list">{rest.map((x) => <li key={x.id}><button type="button" onClick={() => go(x.id)}><b>{x.title}</b><span className="ask__small">{[askHead(x), x.who, x.for && `for ${x.for}`, x.off_until ? 'put off' : null].filter(Boolean).join(', ')}</span></button></li>)}</ul></section>}
      {n && <p className="ask__small" data-testid="ask-count">{countWords(n)}</p>}
    </div>
  );
}
