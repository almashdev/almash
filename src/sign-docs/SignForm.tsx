'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState, type FormEvent, type PointerEvent, type RefObject } from 'react';
import { initialsOf, KIND_WORD, named, shown, signDay, type SignPage } from './model.ts';
import { boxAt, PdfPages, PlaceText } from './PdfPages.tsx';
import { post } from './post.ts';

export interface SignFormProps { token: string; doc: Exclude<SignPage, { status: 'expired' }>; timeZone: string; consent: string; api?: string; vendor?: string }
/** The page of a signer: what to do now, or the signed copy. The business puts its own heading around it. */
export function SignDocument(p: SignFormProps) {
  const { doc, token, timeZone, api = '/api/sign' } = p;
  if (doc.status === 'open') return <SignForm {...p} />;
  return (
    <div className="sd sd-card" data-testid="sign-done">
      <p><strong>You signed this {signDay(doc.signed_at!, timeZone)}.</strong> Thank you, {doc.name.split(' ')[0]}.</p>
      {doc.filed ? <><p>The signed copy is ready, with its certificate. We emailed you this link too.</p><a href={`${api}/${token}`} className="sd-btn">Download the signed PDF</a></>
        : doc.waiting ? <p role="status">{doc.waiting === 1 ? 'One more person has' : `${doc.waiting} more people have`} to sign. We email you the signed copy when everyone has. You can close this page.</p>
          : <p role="status">We are making the signed copy. We email you the link to it in a few minutes, and you can close this page.</p>}
    </div>
  );
}

/** The PDF with their places marked, the same places as plain fields under it, then the signature and the consent. */
function SignForm({ token, doc, timeZone, consent, api = '/api/sign', vendor }: SignFormProps) {
  const router = useRouter(), url = `${api}/${token}`;
  const [values, setValues] = useState<Record<string, string>>({});
  const [name, setName] = useState('');
  const [method, setMethod] = useState<'typed' | 'drawn'>('typed');
  const [agree, setAgree] = useState(false);
  const [inked, setInked] = useState(false);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const [tried, setTried] = useState(false);
  const pad = useRef<HTMLCanvasElement>(null);
  const today = signDay(new Date().toISOString(), timeZone);
  const mine = doc.fields.filter((f) => f.kind === 'text' || f.kind === 'check');
  const missing = [...mine.filter((f) => f.required && !values[f.id]?.trim()).map((f) => `Fill in ${f.label || `the place on page ${f.page}`}.`), ...(name.trim() ? [] : ['Type your full name.']), ...(method === 'drawn' && !inked ? ['Draw your signature.'] : []), ...(agree ? [] : ['Tick the box to agree.'])];
  const set = (id: string, v: string) => setValues((all) => ({ ...all, [id]: v }));
  const go = (id: string) => { const el = document.getElementById(id); el?.scrollIntoView({ block: 'center' }); el?.focus({ preventScroll: true }); };
  // the PDF is on the screen: only now is it "opened" (a mail program that follows the link is not a reader)
  const seen = useCallback(() => { void post(url, { what: 'seen' }); }, [url]);
  // what is missing goes away as they fill it in
  const error = tried && missing.length ? missing.join(' ') : state.error;
  async function sign(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (missing.length || state.busy) return;
    setState({ busy: true });
    const r = await post(url, { method, signed_name: name, drawing: method === 'drawn' ? pad.current?.toDataURL('image/png') : undefined, consent: agree, file_sha256: doc.file_sha256, values });
    if (!r.ok) return setState({ busy: false, error: r.message });
    router.refresh(); window.scrollTo({ top: 0 });
  }
  return (
    <form onSubmit={(e) => void sign(e)} className="sd sd-sign" noValidate>
      <section aria-labelledby="sg-read"><h2 id="sg-read">1. Read it</h2>
        <p>Your places are marked. Tap one to fill it in. <a href={url}>Download the PDF</a></p>
        <PdfPages url={url} vendor={vendor} onReady={seen} over={(n) => doc.fields.filter((f) => f.page === n).map((f) => {
          const text = f.kind === 'signature' && method === 'drawn' ? (inked ? 'Signed below' : null) : shown(f, { name: f.kind === 'signature' ? name.trim() : doc.name, date: today, initials: initialsOf(doc.name), values });
          return <button key={f.id} type="button" onClick={() => go(f.kind === 'text' || f.kind === 'check' ? `sg-${f.id}` : 'sg-name')} aria-label={named(`Go to ${f.label || KIND_WORD[f.kind]}`, text)} data-testid="sign-place" className="sd-place" style={boxAt(f)}>{text && <PlaceText kind={f.kind} h={f.h}>{text}</PlaceText>}</button>;
        })} /></section>
      {mine.length > 0 && (
        <section aria-labelledby="sg-fill"><h2 id="sg-fill">2. Fill in your places</h2>
          {mine.map((f) => f.kind === 'check'
            ? <label key={f.id} className="sd-check"><input id={`sg-${f.id}`} type="checkbox" checked={!!values[f.id]} onChange={(e) => set(f.id, e.target.checked ? 'yes' : '')} /><span>{f.label || `Tick box on page ${f.page}`}{f.required ? '' : ' (optional)'}</span></label>
            : <label key={f.id} className="sd-field">{f.label || `Text on page ${f.page}`}{f.required ? '' : ' (optional)'}<input id={`sg-${f.id}`} value={values[f.id] ?? ''} maxLength={500} onChange={(e) => set(f.id, e.target.value)} /></label>)}
        </section>)}
      <section aria-labelledby="sg-sign" className="sd-card"><h2 id="sg-sign">{mine.length ? 3 : 2}. Sign</h2>
        <label className="sd-field">Your full name, as on the document: {doc.name}<input id="sg-name" value={name} autoComplete="name" maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
        <div role="group" aria-label="How you sign" className="sd-tabs">{(['typed', 'drawn'] as const).map((m) => <button key={m} type="button" aria-pressed={method === m} onClick={() => { setMethod(m); setInked(false); }}>{m === 'typed' ? 'Use my typed name' : 'Draw my signature'}</button>)}</div>
        {method === 'drawn' && <DrawPad pad={pad} inked={inked} setInked={setInked} />}
        <label className="sd-check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>{consent}</span></label>
        <button type="submit" disabled={state.busy} className="sd-btn">{state.busy ? 'Signing' : 'Sign and finish'}</button>
        {error && <p role="alert" className="sd-bad">{error}</p>}
      </section>
    </form>
  );
}

function DrawPad({ pad, inked, setInked }: { pad: RefObject<HTMLCanvasElement | null>; inked: boolean; setInked: (v: boolean) => void }) {
  const on = useRef(false);
  const at = (e: PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 900, ((e.clientY - r.top) / r.height) * 300] as const; };
  function down(e: PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget.getContext('2d');
    if (!c) return;
    e.currentTarget.setPointerCapture(e.pointerId); on.current = true;
    c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = 'rgb(13, 26, 102)';
    c.beginPath(); c.moveTo(...at(e));
  }
  function move(e: PointerEvent<HTMLCanvasElement>) { const c = e.currentTarget.getContext('2d'); if (!on.current || !c) return; c.lineTo(...at(e)); c.stroke(); if (!inked) setInked(true); }
  const up = () => { on.current = false; };
  return (
    <div className="sd-pad"><canvas ref={pad} width={900} height={300} data-testid="sign-pad" role="img" aria-label="Draw your signature here with a finger or the mouse. You can use your typed name instead." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      <button type="button" className="sd-link" onClick={() => { pad.current?.getContext('2d')?.clearRect(0, 0, 900, 300); setInked(false); }}>Clear and draw again</button></div>
  );
}
