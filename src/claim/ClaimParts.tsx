'use client';
import { useId, useRef, useState, type ReactNode } from 'react';
import { DOC_MAX, DOC_TYPES, PASSWORD_MIN, STEP_TITLE, passwordProblem, stepLine, stepsOf, type ClaimAnswer, type ClaimState, type ClaimStep, type ClaimView, type ClaimWords } from './model.ts';

// The pages of a claim, for every brand: its words, colours (--clm-* in claim.css) and server actions come in as props.
// What was typed stays when something is refused, and the answer stands beside the button.
export type ClaimAction = (fd: FormData) => Promise<ClaimAnswer>;
type W = { words: ClaimWords };

function useSend(action: ClaimAction, w: ClaimWords, done?: (r: ClaimAnswer) => void) {
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<ClaimAnswer | null>(null);
  const send = async (fd: FormData) => {
    setBusy(true); setSaid(null);
    let r: ClaimAnswer;
    try { r = await action(fd); } catch { r = { ok: false, message: w.failed }; }
    if (r.ok && r.go) { window.location.assign(r.go); return; }   // a whole page: the new session counts everywhere
    setBusy(false); setSaid(r);
    if (r.ok) done?.(r);
  };
  return { busy, said, send, refuse: (message: string) => setSaid({ ok: false, message }) };
}
type Send = ReturnType<typeof useSend>;
const Foot = ({ s, w, label, quiet }: { s: Send; w: ClaimWords; label: string; quiet?: boolean }) => (
  <>{s.said?.message ? <p className={`clm-said${s.said.ok ? '' : ' clm-bad'}`} role={s.said.ok ? 'status' : 'alert'}>{s.said.message}</p> : null}
    <button className={`clm-btn${quiet ? ' clm-quiet' : ''}`} disabled={s.busy} aria-busy={s.busy}>{s.busy ? w.working : label}</button></>
);
const on = (s: Send, check?: (fd: FormData) => string) => (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const fd = new FormData(e.currentTarget), bad = check?.(fd);
  if (bad) s.refuse(bad); else void s.send(fd);
};
const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => <label className="clm-field"><span>{label}</span>{children}{hint ? <small>{hint}</small> : null}</label>;

/** "Claim this business": the address, and after it the one answer everybody gets, with the way for a document. `children`: the brand's bot check. */
export function ClaimStart({ slug, start, sendDoc, words: w, children }: W & { slug: string; start: ClaimAction; sendDoc: ClaimAction; children?: ReactNode }) {
  const [key, setKey] = useState<string | null>(null), s = useSend(start, w, (r) => setKey(r.key ?? '')), d = useSend(sendDoc, w), box = useRef<HTMLDivElement>(null);
  if (key !== null) return (
    <div className="clm" ref={box} data-testid="claim-sent"><p className="clm-said" role="status">{w.answer}</p>
      {d.said?.ok ? <p className="clm-said" role="status">{d.said.message ?? w.docDone}</p> : <form className="clm-form clm-line" data-testid="claim-doc" onSubmit={on(d, (fd) => { const f = fd.get('doc'); return !(f instanceof File) || !f.size ? 'Choose a file first.' : f.size > DOC_MAX ? 'That file is over 10 MB.' : ''; })}>
        <h2>{w.docTitle}</h2><p>{w.docLead}</p><input type="hidden" name="key" value={key} /><Field label={w.doc}><input type="file" name="doc" accept={DOC_TYPES.join(',')} required /></Field><Foot s={d} w={w} label={w.docSend} quiet /></form>}</div>
  );
  return (
    <form className="clm clm-form" data-testid="claim-start" onSubmit={on(s)}><input type="hidden" name="slug" value={slug} />
      <Field label={w.email} hint={w.emailHint}><input type="email" name="email" autoComplete="email" maxLength={200} required /></Field>
      <Field label={w.name}><input type="text" name="name" autoComplete="name" minLength={2} maxLength={80} required /></Field>
      {children}<Foot s={s} w={w} label={w.send} /></form>
  );
}

/** The page of an emailed link. Opening it changes nothing (mail scanners open links): the button does. */
export function ClaimLink({ token, view, enter, again, words: w }: W & { token: string; view: ClaimView; enter: ClaimAction; again: ClaimAction }) {
  const s = useSend(view.state === 'again' ? again : enter, w);
  return (
    <form className="clm clm-form" data-testid={`claim-${view.state}`} onSubmit={on(s)}><input type="hidden" name="token" value={token} />
      <p>{view.state === 'again' ? w.againLead(view.mail) : w.openLead}</p>{s.said?.ok ? <p className="clm-said" role="status">{s.said.message ?? w.againDone}</p> : <Foot s={s} w={w} label={view.state === 'again' ? w.again : view.started ? w.goOn : w.open} />}</form>
  );
}

/** The steps: details, password (when this address has none), terms. The server saves each one and says which is next. */
export function ClaimStepForms({ state, save, words: w }: W & { state: ClaimState; save: ClaimAction }) {
  const [back, setBack] = useState(false), step: ClaimStep = back ? 'details' : state.step, steps = stepsOf(state), at = steps.indexOf(step), id = useId();
  const s = useSend(save, w), [seen, setSeen] = useState(false), d = state.details;
  return (
    <section className="clm" aria-labelledby={id} data-testid="claim-steps">
      <ol className="clm-steps" aria-label={stepLine(state, step)}>{steps.map((x, i) => <li key={x} aria-current={x === step ? 'step' : undefined} data-done={i < at || undefined}><span aria-hidden="true">{i < at ? '\u2713' : i + 1}</span>{STEP_TITLE[x]}</li>)}</ol>
      <h2 id={id}>{STEP_TITLE[step]}</h2>
      <form key={step} className="clm-form" onSubmit={on(s, (fd) => (step === 'password' ? passwordProblem(String(fd.get('password') ?? '')) : ''))}>
        <input type="hidden" name="step" value={step} />
        {step === 'details' ? <>
          <Field label={w.yourName}><input name="name" autoComplete="name" defaultValue={d.name ?? ''} minLength={2} maxLength={80} required /></Field>
          <Field label={w.businessName}><input name="business" autoComplete="organization" defaultValue={d.business ?? ''} minLength={2} maxLength={120} required /></Field>
          <Field label={w.phone}><input name="phone" type="tel" autoComplete="tel" defaultValue={d.phone ?? ''} maxLength={40} /></Field>
          <Field label={w.about}><textarea name="about" defaultValue={d.about ?? ''} maxLength={1000} rows={3} /></Field>
        </> : step === 'password' ? <>
          <input type="hidden" name="username" autoComplete="username" value={state.email} readOnly />
          <Field label={w.password} hint={w.passwordHint}><span className="clm-pass"><input name="password" type={seen ? 'text' : 'password'} autoComplete="new-password" minLength={PASSWORD_MIN} maxLength={200} required /><button type="button" onClick={() => setSeen(!seen)}>{seen ? w.hide : w.show}</button></span></Field>
        </> : <>
          <input type="hidden" name="sha256" value={state.terms.sha256} />
          <div className="clm-terms" tabIndex={0} role="group" aria-label="Terms">{state.terms.body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
          <label className="clm-check"><input type="checkbox" name="agree" required /><span>{w.agree}</span></label>
          <Field label={w.sign}><input name="signed" autoComplete="off" minLength={2} maxLength={80} required /></Field>
        </>}
        <Foot s={s} w={w} label={step === 'terms' ? w.finish : w.next} />
        {step !== 'details' ? <button type="button" className="clm-link" onClick={() => setBack(true)}>{w.back}</button> : null}
      </form>
      <p className="clm-note">{w.signInWith} <strong>{state.email}</strong>. {w.fixed}</p><p className="clm-note">{w.saved}</p>
    </section>
  );
}
