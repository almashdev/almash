'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { poller } from '../live/poll.ts';
import { showPill } from '../ui/pill.ts';
import { AskCard, sendAsk } from './AskCard.tsx';
import { ASK_GUARD_MS, ASK_LOOK_MS, askHead, askOutcome, askView, isAskPage, NO_ASK, type Ask, type AskBusy, type AskList } from './model.ts';

// A question an agent asks a person opens over the whole screen, on every page of the Admin and staff portals (REQ-161). Mount it once in each
// portal layout. Drawn as a modal <dialog>: the page below keeps everything typed in it. Styles: @almash/kit/ask/ask.css.
/** A signature box, the signing steps or a handover on the page. A business adds its own with `holds`. */
export const ASK_HOLDS = '.sd-pad, [data-testid="sign-pad"], [data-testid="esign-flow"], [data-ask-hold]';
/** An answer being typed on the question's own page: it is never taken away. */
const typed = (self: HTMLDialogElement | null): boolean => [...(self?.querySelectorAll('textarea') ?? [])].some((t) => t.value.trim() !== '');
/** Something typed but not sent, a window of the page that is open, or a call: the question waits in one line. `hold`: out of sight. */
function busyNow(self: HTMLDialogElement | null, holds: string, onCall: () => boolean): AskBusy {
  if (!typed(self) && document.querySelector(holds)) return 'hold';
  if (onCall()) return true;
  if ([...document.querySelectorAll('dialog[open]')].some((d) => d !== self)) return true;
  const a = document.activeElement;
  if (!a || self?.contains(a)) return false;
  return a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement || (a instanceof HTMLElement && a.isContentEditable)
    || (a instanceof HTMLInputElement && !['button', 'submit', 'checkbox', 'radio'].includes(a.type));
}
const noCall = () => false;

export function AskScreen({ endpoint = '/api/staff/ask', quiet = false, version, every = 15_000, holds = ASK_HOLDS, onCall = noCall }: {
  endpoint?: string; /** an Admin looks at somebody else's portal, or a customer holds the device */ quiet?: boolean;
  /** anything that changes when the live topic "ask" does: it reads again at once */ version?: string | number | null; /** how often it asks for news, ms */ every?: number;
  /** what on a page holds the person: a selector */ holds?: string; /** a call rings or runs (module scope: () => voiceState().phase !== 'idle'); leave it out where there is no phone */ onCall?: () => boolean;
}) {
  const [list, setList] = useState<AskList>(NO_ASK);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState<AskBusy>(false);
  const [aside, setAside] = useState<string[]>([]);
  const [want, setWant] = useState<string | null>(null); // "Answer" pressed on the line: it opens during a call too
  const [shown, setShown] = useState<Ask | null>(null);  // the one on screen, kept while it is open
  const [late, setLate] = useState<Ask | null>(null);    // settled elsewhere while an answer was typed here
  const [note, setNote] = useState<string | null>(null);
  const dlg = useRef<HTMLDialogElement>(null), cur = useRef<Ask | null>(null), since = useRef(0), call = useRef(false), stopped = useRef(false), asked = useRef(0);
  const onPage = isAskPage(usePathname() ?? '');
  const look = useCallback(() => {
    const c = onCall();
    if (c && !call.current) setWant(null); // a new call: the page steps back to one line
    call.current = c;
    setBusy(busyNow(dlg.current, holds, onCall)); setNow(Date.now());
  }, [holds, onCall]);
  const load = useCallback(async () => {
    if (stopped.current) return;
    const n = ++asked.current, r = await sendAsk(endpoint, { action: 'read', what: 'list' });
    if (r.status === 401 || r.status === 403) { stopped.current = true; return; }
    if (!r.ok || n !== asked.current) return; // busy or offline: the next look reads it. An older answer never replaces a newer one
    const got = r.data as AskList, at = Date.now(), was = cur.current, said = was ? askOutcome(got.questions, was.id, at) : null;
    if (was && said) {
      const keep = typed(dlg.current) && !got.questions.find((x) => x.id === was.id)?.off_until;
      const more = keep || askView(got.questions, at, { busy: false, aside: [], onPage: false }).mode !== 'none';
      if (keep) setLate(was);
      setNote(more ? said : null);
      if (!more) showPill({ message: said, tone: 'ok', ms: 5000 }); // nothing follows on the screen: the line shows on the page below
      cur.current = null;
    }
    setList(got); look();
  }, [endpoint, look]);
  useEffect(() => { if (!quiet) void load(); }, [load, quiet, version]);
  useEffect(() => {
    if (quiet) return;
    const due = poller(every), t = setInterval(() => { if (due()) void load(); }, every);
    const back = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [load, quiet, every]);
  const any = list.questions.length > 0;
  useEffect(() => {
    if (!any) return;
    const t = setInterval(look, ASK_LOOK_MS);
    return () => clearInterval(t);
  }, [any, look]);

  const view = askView(list.questions, now, { busy: busy === 'hold' ? busy : busy && !list.questions.some((x) => x.id === want), aside, onPage, shown: shown?.id });
  const q = late ?? view.q;
  const mode = late ? (busy && want !== late.id ? 'bar' : 'full') : view.mode;
  useEffect(() => {
    const d = dlg.current;
    if (!late) cur.current = q;
    if (!d) return;
    if (mode === 'full' && !d.open) d.showModal();
    if (mode !== 'full' && d.open) d.close();
  }, [mode, q, late]);
  useEffect(() => {
    if (mode !== 'full') return;
    since.current = Date.now();
    dlg.current?.querySelector<HTMLElement>('#ask-t')?.focus(); // the keyboard starts on the title, never on an answer: a key meant for the page below answers nothing
  }, [mode, q?.id]);
  if (q && mode === 'full' && shown?.id !== q.id) setShown(q);
  if (quiet) return null;
  // closed, or its record opened: all that wait now step down to the line, so the next one does not cover what the person went to. A new one covers again
  const putAside = () => { setWant(null); setNote(null); setAside(list.questions.map((x) => x.id)); };
  const close = () => { if (late) { setLate(null); setNote(null); } else if (q) putAside(); };
  return (
    <>
      <dialog ref={dlg} className="ask-full" aria-labelledby="ask-t" data-testid="ask-full" onCancel={(e) => { e.preventDefault(); close(); }}
        onClose={() => { if (mode === 'full' && q && !late) putAside(); }}
        onClickCapture={(e) => { if (Date.now() - since.current < ASK_GUARD_MS) { e.preventDefault(); e.stopPropagation(); } }}>
        {/* an iPhone has no Esc and no back: the question steps down to one line on the page below */}
        {q && <button type="button" className="ask-b ask-b--small ask-full__x" onClick={close} data-testid="ask-close">Close</button>}
        {q && <div className="ask-full__in">
          {note && <p className="ask__note" role="status" data-testid="ask-note">{note}</p>}
          {!late && view.more > 0 && <p className="ask__small">{view.more} more after this one</p>}
          <AskCard key={q.id} q={q} list={list} endpoint={endpoint} titleId="ask-t" onRecord={putAside} onSaid={(r) => { if (r.ok) setLate(null); void load(); }} />
        </div>}
      </dialog>
      {mode === 'bar' && q && (
        <div className="ask-bar" role="status" data-testid="ask-bar"><span><b>{askHead(q)}:</b> {q.title}</span>
          <button type="button" className="ask-b ask-b--small ask-b--on" onClick={() => { setAside((a) => a.filter((x) => x !== q.id)); setWant(q.id); }} data-testid="ask-bar-open">Answer</button></div>)}
    </>
  );
}
