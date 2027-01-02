// The plans side by side (REQ-115): what each one gives, its price from the settings, the one you are on, and the one thing you can do.
// Server component. The brand passes app.plan_view, its words and its own server action, which gets `do` and `plan` and shows a refusal
// in `message`. Styles: @almash/kit/plans/plans.css (colours: --pl-*).
import { PLAN_WORDS, planAction, planDay, planLines, planMoney, planNotice, type PlanData, type PlanDo, type PlanWords } from './model.ts';

const LABEL: Record<PlanDo, (name: string) => string> = { choose: (n) => `Upgrade to ${n}`, pay: () => 'Pay with another card', cancel: (n) => `Go back to ${n}`, resume: (n) => `Keep ${n}` };

export function PlanPicker({ d, action, words = PLAN_WORDS, message, taxNote }:
  { d: PlanData; action: (fd: FormData) => void | Promise<void>; words?: PlanWords; message?: { ok: boolean; text: string } | null; taxNote?: string }) {
  const notice = planNotice(d), s = d.subscription;
  const paid = d.plans.find((p) => p.key === s?.plan);
  return (
    <section className="akpl" data-testid="plan-picker" aria-label="Plans">
      {message ? <p className={`akpl-note akpl-note--${message.ok ? 'ok' : 'bad'}`} role={message.ok ? 'status' : 'alert'}>{message.text}</p> : null}
      {notice ? <p className={`akpl-note akpl-note--${notice.tone}`} data-testid="plan-notice">{notice.text}</p> : null}
      <ul className="akpl-grid">
        {d.plans.map((p) => {
          const current = p.key === d.current, act = planAction(d, p);
          return (
            <li key={p.key} className={`akpl-card${p.price_cents > 0 ? ' akpl-card--paid' : ''}`} data-plan={p.key}>
              <div className="akpl-head"><h3>{p.name}</h3>{current ? <span className="akpl-now">Your plan</span> : null}</div>
              <p className="akpl-price"><strong>{planMoney(s?.plan === p.key && s.source === 'card' ? s.price_cents : p.price_cents, d.currency)}</strong> <span>{p.price_cents > 0 ? `a ${p.period}` : 'always'}</span></p>
              {p.blurb ? <p className="akpl-blurb">{p.blurb}</p> : null}
              <ul className="akpl-lines">
                {planLines(p, d.plans, words).map((l) => <li key={l.text} className={l.has ? undefined : 'akpl-no'}><span aria-hidden="true">{l.has ? '✓' : '×'}</span><span>{l.has ? null : <span className="akpl-sr">Not included: </span>}{l.text}</span></li>)}
              </ul>
              {act === 'cancel' ? (
                <details className="akpl-stop"><summary>{LABEL.cancel(p.name)}</summary>
                  <form action={action}><input type="hidden" name="do" value="cancel" /><input type="hidden" name="plan" value={s!.plan} />
                    <p>{s!.status === 'past_due' ? `${paid?.name ?? 'Your plan'} stops now and nothing more is charged.` : `${paid?.name ?? 'Your plan'} stays on until ${planDay(s!.period_end)}, then your page goes back to its free address.`}</p>
                    <button type="submit" className="akpl-btn akpl-btn--quiet">Stop {paid?.name ?? 'the plan'}</button></form></details>
              ) : act ? (
                <form action={action}><input type="hidden" name="do" value={act} /><input type="hidden" name="plan" value={p.key} /><button type="submit" className="akpl-btn">{LABEL[act](p.name)}</button></form>
              ) : null}
            </li>);
        })}
      </ul>
      <p className="akpl-small">Paid by card, and renewed from the same card until you stop it.{taxNote ? ` ${taxNote}` : ''}</p>
      {d.receipts.length > 0 ? (
        <details className="akpl-receipts"><summary>Receipts ({d.receipts.length})</summary>
          <ul>{d.receipts.map((r) => <li key={r.number}><span>{planDay(r.paid_at)}</span> <span>{planMoney(r.amount_cents, d.currency)}</span> <span>{r.number}</span></li>)}</ul></details>) : null}
    </section>);
}
