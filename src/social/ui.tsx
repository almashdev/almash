// REQ-008 (REQ-078: built once): the staff page of the social plan. Server component. The brand passes the plan
// (app.social_plan through its door), its site origin, the link builder for another month and its own Form, the brand's
// action form that calls the door's social_decide and shows a refusal in plain words. Styles: @almash/kit/social/social.css.
import type { ReactNode } from 'react';
import { ACTION_WORDS, SOCIAL_EMPTY, STATE_WORDS, channelName, dayName, formatName, monthName, planSummary, postActions, type SocialDo, type SocialPlan } from './model.ts';

export interface SocialFormProps { label: string; hidden: { id: string; do: SocialDo }; quiet?: boolean; children?: ReactNode }
export type SocialForm = (p: SocialFormProps) => ReactNode;

export function SocialPlanView({ plan, origin, monthHref, Form }: { plan: SocialPlan; origin: string; monthHref: (m: string) => string; Form: SocialForm }) {
  const drafts = plan.rows.filter((r) => r.status === 'draft');
  return (
    <div className="sp" data-guide="social-plan">
      <section className="sp-card" aria-labelledby="sp-month">
        <h2 className="sp-h2" id="sp-month">{monthName(plan.month)}</h2>
        <p className="sp-small">{planSummary(plan)}</p>
        {plan.months.length > 1 ? <ul className="sp-months">{plan.months.map((m) => <li key={m}><a href={monthHref(m)} aria-current={m === plan.month ? 'page' : undefined}>{monthName(m)}</a></li>)}</ul> : null}
        {drafts.length > 1 ? <Form label={`Approve all ${drafts.length} drafts`} hidden={{ id: drafts[0]!.id, do: 'approve_all' }} /> : null}
      </section>
      <section className="sp-card" aria-labelledby="sp-posts">
        <h2 className="sp-h2" id="sp-posts">Posts ({plan.rows.length})</h2>
        {plan.rows.length === 0 ? <p className="sp-muted">{SOCIAL_EMPTY}</p> : (
          <ul className="sp-list" data-testid="social-posts">{plan.rows.map((r) => {
            const acts = postActions(r.status);
            return (
              <li key={r.id} className="sp-post">
                <p className="sp-head"><strong>{dayName(r.day)} at {r.time}</strong> <span>{channelName(r.channel)} · {formatName(r.format)} · {r.pillar}</span> <span className={`sp-pill sp-pill--${r.status}`}>{STATE_WORDS[r.status] ?? r.status}</span>{r.by ? <span className="sp-muted"> by {r.by}</span> : null}</p>
                {acts.includes('save') ? (
                  <Form label={ACTION_WORDS.save} quiet hidden={{ id: r.id, do: 'save' }}>
                    <label className="sp-label">Caption<textarea name="caption" defaultValue={r.caption} rows={4} minLength={10} maxLength={2200} className="sp-input" /></label>
                  </Form>) : <p className="sp-caption">{r.caption}</p>}
                {r.path ? <p className="sp-small">Link in the post: <span className="sp-mono">{r.path.startsWith('https://') ? r.path : `${origin}${r.path}`}</span></p> : null}
                {r.posted_url ? <a className="sp-link" href={r.posted_url} target="_blank" rel="noopener noreferrer">See the {channelName(r.channel)} post</a> : null}
                <div className="sp-actions">
                  {acts.filter((a) => a === 'approve' || a === 'regenerate' || a === 'reject').map((a) => <Form key={a} label={ACTION_WORDS[a]} quiet={a !== 'approve'} hidden={{ id: r.id, do: a }} />)}
                </div>
                {acts.includes('posted') ? (
                  <Form label={ACTION_WORDS.posted} hidden={{ id: r.id, do: 'posted' }}>
                    <label className="sp-label">Link to the post (optional)<input name="url" type="url" inputMode="url" placeholder="https://" maxLength={300} className="sp-input" /></label>
                  </Form>) : null}
              </li>);
          })}</ul>)}
      </section>
    </div>
  );
}
