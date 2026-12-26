import type { ReactNode } from 'react';
import { actionWords, fillScript, nextCard, progressWords, STATE_WORDS, waitsOn, type Track } from './model.ts';

/** The guided steps of a supplier (reference platform REQ-1374). On the supplier's first page: the one thing to do now, why, how long and
 *  what comes after, with the whole list folded away. For staff: whose turn it is, what is missing and what to say. `actions`: the
 *  business's own buttons (a nudge, an override). Styles: steps.css. */
export function StepsCard({ t, viewer, brand, supplier = 'the supplier', script, actions }: { t: Track; viewer: 'owner' | 'staff'; brand: string; supplier?: string; script?: Record<string, string>; actions?: ReactNode }) {
  const n = nextCard(t), cur = t.stages.find((s) => s.state === 'current'), turn = waitsOn(t.actor, viewer, brand).replace('the owner', supplier);
  if (viewer === 'owner' && !n) return null;
  const list = <ol className="stp-list">{t.stages.filter((s) => s.state !== 'not_needed' || viewer === 'staff').map((s) => (
    <li key={s.code} data-state={s.state}><span className="stp-dot" aria-hidden="true">{s.state === 'done' ? '\u2713' : ''}</span><span><strong>{s.label}</strong> <span className="stp-small">{STATE_WORDS[s.state]}{viewer === 'staff' && s.override ? ` (${s.override.note})` : ''}</span></span></li>))}</ol>;
  const bar = <><div className="stp-bar" aria-hidden="true"><span style={{ width: `${t.total ? Math.round((t.done / t.total) * 100) : 100}%` }} /></div><p className="stp-small">{progressWords(t)}{viewer === 'staff' && t.days_in_stage > 0 && cur ? `, ${t.days_in_stage} day${t.days_in_stage === 1 ? '' : 's'} at this step` : ''}</p></>;
  if (viewer === 'staff') return (
    <div className="stp" data-testid="steps-card">
      <p><strong>{turn}</strong>{cur ? `. ${actionWords(cur, 'staff')}` : ''}</p>
      {cur && cur.blockers.length > 0 && <><p className="stp-small">Still missing</p><ul>{cur.blockers.map((b) => <li key={b}>{b.replace(/^Your (.)/, (_, c: string) => c.toUpperCase())}</li>)}</ul></>}
      {bar}{list}
      {cur?.actor === 'owner' && <details><summary>What to say when you call</summary><p>{fillScript(cur.call_script, script ?? {})}</p></details>}
      {actions}
    </div>
  );
  return (
    <section className="stp stp-now" aria-label="Your next step" data-testid="steps-card">
      <p className="stp-small">{turn}</p>
      <h2>{n!.title.replace(/\.$/, '')}</h2>
      {n!.why && <p>{n!.why}</p>}
      {n!.left.length > 0 && <ul>{n!.left.map((b) => <li key={b}>{b}</li>)}</ul>}
      <dl><div><dt>Time</dt><dd>{n!.time}</dd></div>{n!.bring && <div><dt>Have ready</dt><dd>{n!.bring}</dd></div>}{n!.after && <div><dt>After this</dt><dd>{n!.after}</dd></div>}</dl>
      {n!.href && <a className="stp-go" href={n!.href}>Do it now</a>}
      {bar}<details><summary>All steps</summary>{list}</details>
    </section>
  );
}
