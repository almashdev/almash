'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react';
import { fillKnown, findFields, KIND_WORD, MAX_FIELDS, MAX_MB, MAX_SIGNERS, named, nextId, onPage, problems, shareOut, signDay, signerOf, signWhen, SIZE, withoutSigner, type DocView, type Field, type Kind, type SignerIn, type SignWords } from './model.ts';
import { boxAt, PdfPages, PlaceText } from './PdfPages.tsx';
import { readPages, type PdfDoc } from './pdf-view.ts';
import { post } from './post.ts';

const KINDS = Object.keys(KIND_WORD) as Kind[];
const NOBODY: SignerIn = { name: '', email: '', party_kind: 'other', party_id: '' };
const BUSY = 'One moment: this is still working.';
const lostWords = (lost: string[] | undefined) => (lost?.length ? `The email to ${lost.join(' and ')} did not go out. Send it again below, or copy the link.` : undefined);

// ---------------------------------------------------------------- who signs
interface Person { kind: string; id: string; name: string; email: string | null; business: string | null }
/** One person who signs: find someone on file, or type a name and an email. */
function Signer({ n, of, value, words, onChange, remove }: { n: number; of: number; value: SignerIn; words: SignWords; onChange: (s: SignerIn) => void; remove?: () => void }) {
  const id = useId();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; people: Person[] } | null>(null);
  const typed = q.trim();
  useEffect(() => {
    if (typed.length < 2) return;
    const stop = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`${words.api}?q=${encodeURIComponent(typed)}`, { cache: 'no-store', signal: stop.signal });
        if (r.ok) setFound({ q: typed, people: ((await r.json()) as { people: Person[] }).people });
      } catch { /* a newer search replaced this one, or the network is away: a name and email can be typed */ }
    }, 200);
    return () => { clearTimeout(t); stop.abort(); };
  }, [typed, words.api]);
  const list = typed.length >= 2 && found?.q === typed ? found.people : null;
  return (
    <fieldset className="sd-signer" data-n={of > 1 ? n % 5 : undefined} data-testid="signer">
      <legend>{of > 1 ? `Signer ${n + 1}` : 'Who signs'}</legend>
      {value.party_kind !== 'other' ? (
        <p className="sd-row" data-testid="picked-signer"><span>{words.party[value.party_kind] ?? 'Person'} on file</span><button type="button" className="sd-link" onClick={() => onChange({ ...value, party_kind: 'other', party_id: '' })}>Someone else</button></p>
      ) : (
        <div className="sd-field"><label htmlFor={`${id}-q`}>Find {words.find}</label>
          <input id={`${id}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, business or email" autoComplete="off" maxLength={60} />
          {list && (list.length ? (
            <ul className="sd-people" data-testid="people">
              {list.map((p) => (<li key={`${p.kind}${p.id}`}><button type="button" onClick={() => { onChange({ party_kind: p.kind, party_id: p.id, name: p.name, email: p.email ?? '' }); setQ(''); }}>
                <strong>{p.name}{p.business && p.business !== p.name ? `, ${p.business}` : ''}</strong><span className="sd-small">{words.party[p.kind] ?? ''}</span></button></li>))}
            </ul>) : <p role="status" className="sd-note">Nobody found. Type their name and email below.</p>)}
        </div>)}
      <div className="sd-two">
        <label className="sd-field">Full name<input required minLength={2} maxLength={120} autoComplete="off" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} /></label>
        <label className="sd-field">Email<input type="email" required maxLength={200} autoComplete="off" value={value.email} onChange={(e) => onChange({ ...value, email: e.target.value })} /></label>
      </div>
      {remove && <button type="button" className="sd-link" onClick={remove}>Take {value.name.trim() || `signer ${n + 1}`} off</button>}
    </fieldset>
  );
}
function Signers({ value, words, onChange, onRemove }: { value: SignerIn[]; words: SignWords; onChange: (s: SignerIn[]) => void; onRemove?: (i: number) => void }) {
  // each keeps its own search box when another is taken off
  const keys = useRef<number[]>([]), next = useRef(0);
  while (keys.current.length < value.length) keys.current.push(next.current++);
  return (
    <div className="sd-stack">
      {value.map((s, i) => <Signer key={keys.current[i]} n={i} of={value.length} value={s} words={words} onChange={(v) => onChange(value.map((x, k) => (k === i ? v : x)))}
        remove={value.length > 1 ? () => { keys.current.splice(i, 1); onRemove ? onRemove(i) : onChange(value.filter((_, k) => k !== i)); } : undefined} />)}
      {value.length < MAX_SIGNERS && <button type="button" className="sd-btn sd-quiet" onClick={() => onChange([...value, NOBODY])}>Add another signer</button>}
    </div>
  );
}

// ---------------------------------------------------------------- upload
/** A new document to sign: the PDF, its title and who signs. The next page finds the places in it. */
export function SignDocUpload({ words }: { words: SignWords }) {
  const router = useRouter();
  const [who, setWho] = useState<SignerIn[]>([NOBODY]);
  const [title, setTitle] = useState(''), own = useRef(false);   // own: they typed it, so another file does not change it
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget), file = body.get('file');
    if (file instanceof File && file.size > MAX_MB * 1024 * 1024) return setState({ busy: false, error: `The file is larger than ${MAX_MB} MB.` });
    body.set('signers', JSON.stringify(who));
    setState({ busy: true });
    const r = await post<{ id: string }>(words.api, body);
    if (r.ok) router.push(`${words.base}/${r.id}`);
    else setState({ busy: false, error: r.message });
  }
  return (
    <form onSubmit={(e) => void send(e)} className="sd sd-stack" data-testid="doc-upload">
      <div className="sd-two">
        <label className="sd-field">PDF, up to {MAX_MB} MB<input name="file" type="file" required accept=".pdf,application/pdf" onChange={(e) => { const n = e.target.files?.[0]?.name; if (n && !own.current) setTitle(n.replace(/\.pdf$/i, '').replace(/[._-]+/g, ' ').trim().slice(0, 100)); }} /></label>
        <label className="sd-field">Title, as the signer sees it<input name="title" required minLength={2} maxLength={100} value={title} onChange={(e) => { own.current = !!e.target.value; setTitle(e.target.value); }} /></label>
      </div>
      <Signers value={who} onChange={setWho} words={words} />
      <button type="submit" disabled={state.busy} title={state.busy ? BUSY : undefined} className="sd-btn">{state.busy ? 'Uploading' : 'Upload and find the places'}</button>
      {state.error && <p role="alert" className="sd-bad">{state.error}</p>}
    </form>
  );
}

// ---------------------------------------------------------------- one document
/** The page of one document: the editor while it is a draft, then who signed, reminders, links and the signed copy. */
export function SignDoc({ doc, words }: { doc: DocView; words: SignWords }) {
  const [lost, setLost] = useState<string | undefined>();
  return doc.state === 'draft' ? <Editor key={doc.id} doc={doc} words={words} onSent={(l) => setLost(lostWords(l))} /> : <Status key={doc.id} doc={doc} words={words} lost={lost} setLost={setLost} />;
}

type Save = { state: 'saved' | 'saving' | 'error'; message?: string };
const signersOf = (d: DocView): SignerIn[] => d.signers.map((s) => ({ name: s.name, email: s.email, party_kind: s.party_kind, party_id: s.party_id ?? '' }));
/** A draft: the places on its pages, found by the tool and checked by staff, who signs, and Send. Every change saves itself. */
function Editor({ doc, words, onSent }: { doc: DocView; words: SignWords; onSent: (lost: string[]) => void }) {
  const router = useRouter(), api = `${words.api}/${doc.id}`, id = useId();
  const [fields, setFields] = useState<Field[]>(doc.fields);
  const [details, setDetails] = useState({ title: doc.title, after_note: doc.after_note ?? '', signers: signersOf(doc) });
  const [picked, setPicked] = useState<string | null>(null);
  const [save, setSave] = useState<Save>({ state: 'saved' });
  const [found, setFound] = useState<string | null>(null);
  const [send, setSend] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const pdf = useRef<PdfDoc | null>(null), version = useRef(doc.updated_at), latest = useRef({ fields, details });
  useEffect(() => { latest.current = { fields, details }; });

  // one save at a time, always of what is on the screen now
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const flush = useCallback(() => (queue.current = queue.current.then(async () => {
    setSave({ state: 'saving' });
    const r = await post<{ updated_at: string }>(api, { what: 'save', ...latest.current.details, fields: latest.current.fields });
    if (r.ok) version.current = r.updated_at;
    setSave(r.ok ? { state: 'saved' } : { state: 'error', message: r.message });
    return r.ok;
  })), [api]);
  const [edits, setEdits] = useState(0);
  // not while it is being sent: a save in between would make a newer version than the one that is sent, and the send is refused
  const sending = useRef(false);
  useEffect(() => { if (!edits) return; const t = setTimeout(() => { if (!sending.current) void flush(); }, 700); return () => clearTimeout(t); }, [edits, flush]);
  const change = useCallback((next: (f: Field[]) => Field[]) => { setFields(next); setEdits((n) => n + 1); }, []);
  const set = (fid: string, p: Partial<Field>) => change((all) => all.map((f) => (f.id === fid ? onPage({ ...f, ...p }) : f)));
  const edit = (p: Partial<typeof details>) => { setDetails((d) => ({ ...d, ...p })); setEdits((n) => n + 1); };

  const search = useCallback(async (replace: boolean) => {
    if (!pdf.current) return;
    try {
      const first = latest.current.details.signers[0]!, known = doc.signers.find((s) => s.party_id && s.party_id === first.party_id)?.known;
      const got = fillKnown(shareOut(findFields(await readPages(pdf.current)), latest.current.details.signers.length), { email: first.email, phone: known?.phone, business: known?.business });
      setFound(got.length ? `Found ${got.length} ${got.length === 1 ? 'place' : 'places'}. Check them, then send.` : 'No places found in this PDF. Add them with the buttons.');
      if (got.length && (replace || !latest.current.fields.length)) { change(() => got); setPicked(null); }
    } catch { setFound('This PDF could not be searched. Add the places with the buttons.'); }
  }, [change, doc.signers]);
  const onReady = useCallback((d: PdfDoc) => { pdf.current = d; if (!latest.current.fields.length) void search(false); }, [search]);

  /** A new place in the middle of the page that is on the screen. */
  function add(kind: Kind) {
    if (fields.length >= MAX_FIELDS) return;
    let page = 1, y = 0.45, most = 0;
    for (const el of document.querySelectorAll<HTMLElement>('[data-page]')) {
      const r = el.getBoundingClientRect(), top = Math.max(r.top, 0), low = Math.min(r.bottom, window.innerHeight);
      if (low - top > most) { most = low - top; page = Number(el.dataset.page); y = ((top + low) / 2 - r.top) / r.height; }
    }
    // a new signature goes to the first signer who has none yet; everything else to the signer of the place that is picked
    const without = details.signers.findIndex((_, i) => !fields.some((f) => f.kind === 'signature' && signerOf(f) === i)), n = kind === 'signature' && without > 0 ? without : at?.who === 'signer' ? signerOf(at) : 0;
    const [w, h] = SIZE[kind], fid = nextId(fields);
    change((all) => [...all, { id: fid, kind, who: 'signer', ...(n ? { n } : {}), page, ...onPage({ x: 0.5 - w / 2, y: y - h / 2, w, h }), ...(kind === 'text' ? { required: true } : {}) }]);
    setPicked(fid);
  }
  const remove = (fid: string) => { change((all) => all.filter((f) => f.id !== fid)); setPicked(null); };
  async function sendIt() {
    setSend({ busy: true }); sending.current = true;
    const stop = (error: string) => { sending.current = false; setSend({ busy: false, error }); setEdits((n) => n + 1); };
    if (!(await flush())) return stop('It did not save, so it was not sent. Fix the message below first.');
    const r = await post<{ lost: string[] }>(api, { what: 'send', updated_at: version.current });
    if (!r.ok) return stop(r.message);
    onSent(r.lost);
    router.refresh();
  }
  const wrong = useMemo(() => problems(fields, details.signers), [fields, details.signers]);
  const at = fields.find((f) => f.id === picked), many = details.signers.length > 1, mine = at && (at.kind === 'text' || at.kind === 'check');
  const nameOf = (n: number) => details.signers[n]?.name.trim() || `Signer ${n + 1}`;
  return (
    <div className="sd sd-split">
      <div className="sd-main">
        <p className="sd-row sd-note"><span role="status">{found ?? 'Drag a place to move it, or its corner to size it. Arrow keys work too.'}</span><button type="button" className="sd-link" onClick={() => void search(true)}>Find the places again</button></p>
        <div className="sd-tools" role="toolbar" aria-label="Add a place">{KINDS.map((k) => <button key={k} type="button" onClick={() => add(k)} className="sd-btn sd-quiet">Add {KIND_WORD[k].toLowerCase()}</button>)}</div>
        <PdfPages url={api} vendor={words.vendor} onReady={onReady} over={(n) => fields.filter((f) => f.page === n).map((f) => <Place key={f.id} f={f} who={nameOf(signerOf(f))} many={many} on={f.id === picked} pick={() => setPicked(f.id)} set={(p) => set(f.id, p)} remove={() => remove(f.id)} />)} />
      </div>
      <div className="sd-side">
        {at && (
          <section aria-labelledby={`${id}-place`} className="sd-card sd-now" data-testid="place-panel">
            <h2 id={`${id}-place`}>This place, page {at.page}</h2>
            <label className="sd-field">What goes here<select value={at.kind} onChange={(e) => { const kind = e.target.value as Kind, own = kind === 'text' || kind === 'check'; set(at.id, { kind, who: own ? at.who : 'signer', value: undefined, required: kind === 'text' && at.who === 'signer' ? true : undefined }); }}>{KINDS.map((k) => <option key={k} value={k}>{KIND_WORD[k]}</option>)}</select></label>
            {(many || mine) && <label className="sd-field">Who fills it in<select value={at.who === 'us' ? 'us' : String(signerOf(at))} onChange={(e) => { const us = e.target.value === 'us'; set(at.id, { who: us ? 'us' : 'signer', n: us ? undefined : Number(e.target.value) || undefined, value: undefined, required: !us && at.kind === 'text' ? true : undefined }); }}>
              {details.signers.map((_, i) => <option key={i} value={i}>{many ? nameOf(i) : 'The signer'}</option>)}{mine && <option value="us">{words.brand}, before it is sent</option>}</select></label>}
            {mine && <>
              <label className="sd-field">Name of this place<input value={at.label ?? ''} maxLength={80} placeholder="Business address" onChange={(e) => set(at.id, { label: e.target.value })} /></label>
              {at.who === 'us' && at.kind === 'text' && <label className="sd-field">What we fill in<input value={at.value ?? ''} maxLength={500} onChange={(e) => set(at.id, { value: e.target.value })} /></label>}
              {at.kind === 'check' && at.who === 'us' && <label className="sd-check"><input type="checkbox" checked={!!at.value} onChange={(e) => set(at.id, { value: e.target.checked ? 'yes' : undefined })} /><span>Ticked</span></label>}
              {at.who === 'signer' && <label className="sd-check"><input type="checkbox" checked={!!at.required} onChange={(e) => set(at.id, { required: e.target.checked })} /><span>They must fill this in</span></label>}
            </>}
            {(at.kind === 'name' || at.kind === 'date' || at.kind === 'initials') && <p className="sd-note">This fills itself in when they sign.</p>}
            <button type="button" onClick={() => remove(at.id)} className="sd-btn sd-quiet">Remove this place</button>
          </section>)}
        <section aria-labelledby={`${id}-details`} className="sd-card">
          <h2 id={`${id}-details`}>Details</h2>
          <label className="sd-field">Title<input value={details.title} maxLength={100} onChange={(e) => edit({ title: e.target.value })} /></label>
          <Signers value={details.signers} words={words} onChange={(signers) => edit({ signers })} onRemove={(i) => { change((all) => withoutSigner(all, i)); edit({ signers: details.signers.filter((_, k) => k !== i) }); setPicked(null); }} />
          <label className="sd-field">What we must do once it is signed (optional)<input value={details.after_note} maxLength={200} placeholder="Set up their account" onChange={(e) => edit({ after_note: e.target.value })} /><small>It becomes a To do when everyone has signed. Leave it empty if nobody must act.</small></label>
        </section>
        <section aria-labelledby={`${id}-send`} className="sd-card">
          <h2 id={`${id}-send`}>Send</h2>
          <p className="sd-note">{fields.length} {fields.length === 1 ? 'place' : 'places'}. {many ? `Each of the ${details.signers.length} signers gets an email with their own private link. They can sign in any order.` : 'The signer gets an email with a private link.'}</p>
          {wrong.length > 0 && <ul className="sd-wrong" data-testid="doc-problems">{wrong.map((w) => <li key={w}>{w}</li>)}</ul>}
          <button type="button" onClick={() => void sendIt()} disabled={send.busy || wrong.length > 0} title={wrong[0] ?? (send.busy ? BUSY : undefined)} className="sd-btn">{send.busy ? 'Sending' : 'Send to be signed'}</button>
          {send.error && <p role="alert" className="sd-bad">{send.error}</p>}
          <p role={save.state === 'error' ? 'alert' : 'status'} data-testid="doc-save" className={save.state === 'error' ? 'sd-bad' : 'sd-note'}>{save.state === 'error' ? `Not saved: ${save.message}` : save.state === 'saving' ? 'Saving' : 'Saved'}</p>
        </section>
        <Withdraw api={api} draft base={words.base} />
      </div>
    </div>
  );
}

/** One place on a page: drag it, drag its corner, or use the arrow keys (Shift sizes it, Delete removes it). */
function Place({ f, who, many, on, pick, set, remove }: { f: Field; who: string; many: boolean; on: boolean; pick: () => void; set: (p: Partial<Field>) => void; remove: () => void }) {
  const from = useRef<{ x: number; y: number; f: Field; size: boolean; w: number; h: number } | null>(null);
  function down(e: PointerEvent<HTMLElement>, size: boolean) {
    e.preventDefault(); e.stopPropagation(); pick();
    const page = e.currentTarget.closest<HTMLElement>('[data-page]')!.getBoundingClientRect();
    from.current = { x: e.clientX, y: e.clientY, f, size, w: page.width, h: page.height };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!size) e.currentTarget.focus();
  }
  function move(e: PointerEvent<HTMLElement>) {
    const s = from.current;
    if (!s) return;
    const dx = (e.clientX - s.x) / s.w, dy = (e.clientY - s.y) / s.h;
    set(s.size ? { w: Math.min(s.f.w + dx, 1 - s.f.x), h: Math.min(s.f.h + dy, 1 - s.f.y) } : { x: s.f.x + dx, y: s.f.y + dy });
  }
  const up = () => { from.current = null; };
  function key(e: KeyboardEvent) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) { e.preventDefault(); set(e.shiftKey ? { w: f.w + d[0]! * 0.01, h: f.h + d[1]! * 0.005 } : { x: f.x + d[0]! * 0.005, y: f.y + d[1]! * 0.005 }); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); }
  }
  const word = KIND_WORD[f.kind], us = f.who === 'us', first = who.split(' ')[0]!;
  const text = us ? (f.kind === 'check' ? (f.value ? 'X' : '') : f.value ?? '') : f.kind === 'check' ? '' : many ? `${first}: ${f.kind === 'text' && f.label ? f.label : word}` : f.kind === 'name' ? who : f.label && f.kind === 'text' ? f.label : word;
  return (
    <div className="sd-at" style={boxAt(f)}>
      <button type="button" data-testid="place" data-kind={f.kind} data-us={us || undefined} data-n={many && !us ? signerOf(f) % 5 : undefined} aria-pressed={on} aria-label={many && !us && text ? `${text}, for ${who}, page ${f.page}` : named(`${word}${f.label ? `, ${f.label}` : ''}${many && !us ? `, for ${who}` : ''}, page ${f.page}`, text)} onClick={pick} onKeyDown={key}
        onPointerDown={(e) => down(e, false)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="sd-place sd-grab"><PlaceText kind={f.kind} h={f.h}>{text}</PlaceText></button>
      {on && <span aria-hidden data-testid="place-corner" onPointerDown={(e) => down(e, true)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="sd-corner" />}
    </div>
  );
}

/** A draft goes at once. A sent one stops its links; once somebody has signed it needs a reason, and they are told. */
function Withdraw({ api, draft = false, any = false, base, said }: { api: string; draft?: boolean; any?: boolean; base?: string; said?: (lost?: string[]) => void }) {
  const router = useRouter();
  const [note, setNote] = useState(''), [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  async function go(e: FormEvent) {
    e.preventDefault(); setState({ busy: true });
    const r = await post<{ lost?: string[] }>(api, { what: 'withdraw', note });
    if (!r.ok) return setState({ busy: false, error: r.message });
    said?.(r.lost);
    if (draft && base) router.push(base); else router.refresh();
  }
  return (
    <details className="sd-more"><summary>{draft ? 'Take this draft away' : 'Withdraw it'}</summary>
      <form onSubmit={(e) => void go(e)} className="sd-stack">
        {!draft && <><label className="sd-field">{any ? 'Why (the people who signed read this)' : 'Why, for our own record (optional)'}<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} required={any} minLength={any ? 5 : undefined} /></label><p className="sd-note">The links stop at once and show nothing.{any ? ' The people who signed get an email with your reason.' : ''}</p></>}
        <button type="submit" disabled={state.busy} title={state.busy ? BUSY : undefined} className="sd-btn sd-quiet">{draft ? 'Take it away' : 'Withdraw'}</button>
        {state.error && <p role="alert" className="sd-bad">{state.error}</p>}
      </form></details>
  );
}

function Status({ doc: d, words, lost, setLost }: { doc: DocView; words: SignWords; lost?: string; setLost: (s: string | undefined) => void }) {
  const router = useRouter(), api = `${words.api}/${d.id}`, tz = words.timeZone, id = useId();
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; bad?: boolean; url?: string } | null>(null);
  const waits = ['sent', 'opened', 'part', 'expired'].includes(d.state), many = d.signers.length > 1;
  async function act(key: string, body: Record<string, string>, done: string) {
    setBusy(key); setSaid(null); setLost(undefined);
    const r = await post<{ lost?: string[]; url?: string; id?: string }>(api, body);
    setBusy(null);
    if (!r.ok) return setSaid({ text: r.message, bad: true });
    if (r.id) return router.push(`${words.base}/${r.id}`);
    if (r.url) {
      const copied = await navigator.clipboard.writeText(r.url).then(() => true, () => false);
      return setSaid({ text: `${copied ? 'Copied.' : 'Copy the link below.'} Give it to this person only: it opens their page.`, url: r.url });
    }
    if (r.lost?.length) setLost(lostWords(r.lost)); else setSaid({ text: done });
    router.refresh();
  }
  const btn = (key: string, label: string, body: Record<string, string>, done: string, quiet = true) => <button type="button" className={`sd-btn${quiet ? ' sd-quiet' : ''}`} disabled={!!busy} title={busy ? BUSY : undefined} onClick={() => void act(key, body, done)}>{busy === key ? 'One moment' : label}</button>;
  const steps: Array<[string, string]> = [['Uploaded', `${signWhen(d.created_at, tz)}${d.by ? ` by ${d.by}` : ''}`], ['Sent', d.sent_at ? signWhen(d.sent_at, tz) : ''], ['Signed by everyone', d.signed_at ? signWhen(d.signed_at, tz) : ''], ['Withdrawn', d.withdrawn_at ? `${signWhen(d.withdrawn_at, tz)}${d.withdrawn_why ? `: ${d.withdrawn_why}` : ''}` : '']];
  return (
    <div className="sd sd-split">
      <section aria-labelledby={`${id}-next`} className="sd-side sd-first"><div className="sd-card sd-now" data-testid="doc-next">
        <h2 id={`${id}-next`}>{d.state === 'signed' ? 'Signed' : waits ? (many ? 'Waiting for signatures' : 'Waiting for their signature') : 'Not signed'}</h2>
        {lost && <p role="alert" className="sd-bad">{lost}</p>}
        {d.state === 'signed' && (d.filed ? <a href={`${api}?what=signed`} className="sd-btn">Download the signed PDF</a> : <p role="status" className="sd-note">The signed PDF is being made. It shows here in a minute.</p>)}
        <ul className="sd-list">
          {d.signers.map((s) => (
            <li key={s.id} data-testid="signer-row"><p><strong>{s.name}</strong> <span className="sd-small">{words.party[s.party_kind] ?? ''}</span></p>
              <p className="sd-small sd-break">{s.email}</p>
              <p>{s.signed_at ? `Signed ${signWhen(s.signed_at, tz)}` : !waits ? 'Did not sign' : s.ended ? 'Their link has ended' : `${s.opened_at ? `Opened ${signWhen(s.opened_at, tz)}` : 'Not opened yet'}, the link works until ${signDay(s.link_until!, tz)}`}</p>
              {waits && !s.signed_at && <div className="sd-row">
                {s.can_remind ? btn(`r${s.id}`, s.told_at && !s.ended ? 'Send a reminder' : 'Send the email again', { what: 'remind', signer: s.id }, `Sent to ${s.name}.`) : <span className="sd-note">{s.told_count >= 10 ? 'They got 10 emails about this. Call them.' : 'They got an email today. You can remind them tomorrow.'}</span>}
                {!s.ended && btn(`l${s.id}`, 'Copy the link', { what: 'link', signer: s.id }, '')}
              </div>}</li>))}
        </ul>
        {said && <p role={said.bad ? 'alert' : 'status'} className={said.bad ? 'sd-bad' : 'sd-note'}>{said.text}</p>}
        {said?.url && <input readOnly value={said.url} aria-label="Private link" data-testid="doc-link" className="sd-copy" onFocus={(e) => e.target.select()} />}
        {(d.state === 'withdrawn' || d.state === 'expired') && !d.any_signed && !d.files_gone && btn('reopen', 'Change it and send again', { what: 'reopen' }, '')}
        {!d.files_gone && (d.any_signed || d.state === 'signed') && <div className="sd-stack">{btn('copy', 'Make a new one from it', { what: 'copy' }, '')}<p className="sd-note">For a longer period or a change. What is signed here stays signed.</p></div>}
        {waits && <Withdraw api={api} any={d.any_signed} said={(l) => setLost(lostWords(l))} />}
        <dl className="sd-facts">{steps.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}{d.from && <div><dt>Made from</dt><dd><a href={`${words.base}/${d.from.id}`}>{d.from.number}</a></dd></div>}</dl>
        {d.after_note && <p className="sd-note">Once signed: {d.after_note}</p>}
        {!d.files_gone && <p><a href={api}>Download the PDF as sent</a></p>}
      </div></section>
      <div className="sd-main">{d.files_gone ? <p className="sd-card sd-note">The PDF was deleted with the account of the person who had to sign.</p> : <PdfPages key={d.filed ? 'signed' : 'sent'} url={d.filed ? `${api}?what=signed` : api} vendor={words.vendor} over={(n) => (waits ? d.fields : []).filter((f) => f.page === n && f.who === 'signer' && !d.signers[signerOf(f)]?.signed_at).map((f) => (
        <span key={f.id} title={`${f.label ?? KIND_WORD[f.kind]}${many ? `, ${d.signers[signerOf(f)]?.name ?? ''}` : ''}`} className="sd-place" data-n={many ? signerOf(f) % 5 : undefined} style={boxAt(f)} />))} />}</div>
    </div>
  );
}
