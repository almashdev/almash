import { STATUS_WORDS, SOURCE_WORDS, agentName, agentState, changeRows, day, desksOf, type AgentOverview, type AgentRole, type ChangeRow } from './model.ts';

// REQ-050: the Agents page, one for Admin and staff. Staff ask an agent and see their own requests; an Admin sees every agent, what
// waits, what each run did, and switches agents on or off. A server component: `act` is the brand's server action, which passes
// deskAction(fd) to app.agent_desk_do as the signed-in person and shows a refusal in `notice`. The brand gives its colours (--akag-*).

const FIRST = 8;
/** What each agent changed, and its undo, for an Admin. */
function AgentChanges({ rows, act }: { rows: ChangeRow[]; act: (fd: FormData) => Promise<void> }) {
  const list = (part: ChangeRow[]) => (
    <ol className="akag-items">{/* order: newest first, the database's */}
      {part.map((c) => (
        <li key={c.id} className="akag-card" data-testid="agent-change">
          <p className="akag-small">{c.meta}</p>
          <h3>{c.what}{c.label && <>: {c.path ? <a href={c.path}>{c.label}</a> : c.label}</>}</h3>
          {c.lines.map((x) => <p key={x}>{x}</p>)}
          {c.end && <p className="akag-small">{c.end}</p>}
          {c.undo && <details><summary>Undo</summary>
            <form action={act}><input type="hidden" name="action" value="undo" /><input type="hidden" name="id" value={c.id} />
              <p>This puts back what it was before.</p><button type="submit" aria-label={`Undo ${c.what}${c.label ? `, ${c.label}` : ''}`}>Undo it</button></form></details>}
        </li>))}
    </ol>);
  return <>
    <h2>What the agents changed</h2>
    {rows.length === 0 ? <p className="akag-empty">No changes yet.</p> : list(rows.slice(0, FIRST))}
    {rows.length > FIRST && <details><summary>Show {rows.length - FIRST} older changes</summary>{list(rows.slice(FIRST))}</details>}
  </>;
}

/** What an Admin writes for one desk, and what it learned. */
function DeskSettings({ r, many, act, timeZone }: { r: AgentRole; many: boolean; act: (fd: FormData) => Promise<void>; timeZone: string }) {
  const of = many ? `, ${r.label}` : '';
  return <>
    <details><summary>Extra instructions{of}</summary>
      <form action={act}><input type="hidden" name="action" value="note" /><input type="hidden" name="role" value={r.role} />
        <label>For the {r.label} {many ? 'desk' : 'agent'}<textarea name="note" rows={4} maxLength={2000} defaultValue={r.note ?? ''} /></label><button type="submit">Save</button></form></details>
    {r.lessons && r.lessons.length > 0 && <details><summary>Learned from your team{of}: {r.lessons.length}</summary>
      <ul className="akag-calls">{/* order: newest first, the database's */}{r.lessons.map((l) => <li key={l.id}>{l.lesson} <span className="akag-small">{day(l.at, timeZone)}</span>
        <form action={act}><input type="hidden" name="action" value="forget" /><input type="hidden" name="id" value={l.id} /><button type="submit" aria-label={`Remove: ${l.lesson}`}>Remove</button></form></li>)}</ul></details>}
  </>;
}

export function AgentsPanel({ d, act, notice, timeZone = 'America/Toronto' }: { d: AgentOverview; act: (fd: FormData) => Promise<void>; notice?: { text: string; bad?: boolean } | null; timeZone?: string }) {
  const on = d.roles.filter((r) => r.enabled).flatMap(desksOf), label = (role: string) => agentName(d.roles, role);
  return (
    <section className="akag" data-testid="agents" aria-label="Agents">
      {notice && <p className={`akag-note${notice.bad ? ' akag-note--bad' : ''}`} role={notice.bad ? 'alert' : 'status'}>{notice.text}</p>}
      <p className="akag-lead">Each agent has its own work. It answers from our records, previews every change first, and gives a person anything about money, access or an upset customer.</p>
      {on.length === 0 ? <p className="akag-empty">No agent is switched on. {d.admin ? 'Switch one on below when it has passed its academy.' : 'An Admin switches them on.'}</p> : (
        <form action={act} className="akag-card akag-ask">
          <h2>Ask an agent</h2>
          <input type="hidden" name="action" value="ask" />
          <label>Agent<select name="role" required>{on.map((r) => <option key={r.role} value={r.role}>{label(r.role)}{d.roles.some((x) => x.name && x.role === r.role) ? ` (${r.label})` : ''}</option>)}</select></label>
          <label>What should it do<input name="title" required minLength={3} maxLength={200} autoComplete="off" /></label>
          <label>Details (optional)<textarea name="detail" rows={3} maxLength={4000} /></label>
          <button type="submit">Ask</button>
        </form>)}
      <ul className="akag-roles">
        {d.roles.map((r) => (
          <li key={r.role} className="akag-card" data-testid={`agent-${r.role}`}>
            <h2>{r.name ?? r.label}</h2>
            {r.name && <p className="akag-small">{r.label}</p>}
            <p className={`akag-state${r.enabled && r.academy.trained ? ' akag-state--on' : ''}`}>{agentState(r)}</p>
            <p className="akag-small">Last 7 days: {r.done_7d} done, {r.handed_back_7d} given to a person, {r.failed_7d} failed.{r.waiting !== null && ` Waiting now: ${r.waiting}.`}{r.preview_only && ' It prepares changes and never makes them.'}</p>
            {desksOf(r).length > 1 && <ul className="akag-desks" aria-label={`What ${r.name ?? r.label} looks after`}>{/* order: its own work first, the database's */}
              {desksOf(r).map((k) => <li key={k.role} data-testid={`desk-${k.role}`}><strong>{k.label}</strong> <span className="akag-small">{k.academy.trained ? '' : `In training: ${k.academy.passed} of ${k.academy.sections} sections. `}{k.done_7d} done, {k.handed_back_7d} given to a person.{k.waiting ? ` Waiting now: ${k.waiting}.` : ''}{k.preview_only ? ' Some changes it only prepares.' : ''}</span></li>)}</ul>}
            {d.admin && <>
              <form action={act}><input type="hidden" name="action" value="switch" /><input type="hidden" name="role" value={r.role} /><input type="hidden" name="on" value={String(!r.enabled)} />
                <button type="submit" disabled={!r.enabled && !(r.has_key && r.academy.trained)} aria-label={`Switch ${r.enabled ? 'off' : 'on'} ${r.name ?? `the ${r.label} agent`}`}>Switch {r.enabled ? 'off' : 'on'}</button></form>
              {desksOf(r).map((k) => <DeskSettings key={k.role} r={k} many={desksOf(r).length > 1} act={act} timeZone={timeZone} />)}
            </>}
          </li>))}
      </ul>
      {d.admin && d.did && <AgentChanges rows={changeRows(d, timeZone)} act={act} />}
      <h2>{d.admin ? 'What the agents did' : 'Your requests, and what your agent gave to a person'}</h2>
      {d.items.length === 0 ? <p className="akag-empty">Nothing yet.</p> : (
        <ol className="akag-items">
          {d.items.map((i) => (
            <li key={i.id} data-row={i.id} className="akag-card">
              <p className="akag-small">{i.number}, {label(i.role)}, {SOURCE_WORDS[i.source]}{i.asked_by ? ` (${i.asked_by})` : ''}, {day(i.finished_at ?? i.created_at, timeZone)}</p>
              <h3>{i.title}</h3>
              <p><strong className={`akag-status akag-status--${i.status}`}>{STATUS_WORDS[i.status]}</strong>{i.outcome && <> {i.outcome}</>}</p>
              {i.calls && i.calls.length > 0 && <details><summary>{i.calls.length} {i.calls.length === 1 ? 'step' : 'steps'}</summary><ol className="akag-calls">{i.calls.map((c, n) => <li key={n}>{c.tool.replace(/_/g, ' ')}: {c.state}</li>)}</ol></details>}
              {(i.status === 'queued' || i.status === 'running') && <form action={act}><input type="hidden" name="action" value="cancel" /><input type="hidden" name="id" value={i.id} /><button type="submit" aria-label={`Cancel ${i.number}`}>Cancel</button></form>}
              {d.answers && i.source === 'inbox' && (i.status === 'failed' || i.status === 'handed_back') && <details><summary>Decide, and let the agent answer</summary>
                <form action={act}><input type="hidden" name="action" value="answer" /><input type="hidden" name="id" value={i.id} />
                  <label>What you decided<textarea name="note" rows={3} required minLength={3} maxLength={1000} /></label>
                  <p className="akag-small">The agent tells the customer in its own words. For exact words, write: send exactly "...". A refund, a credit or a lower price you write to them yourself.</p>
                  <button type="submit" aria-label={`Answer ${i.number}`}>Send to the agent</button></form></details>}
              {d.answers && i.source === 'inbox' && <form action={act}><input type="hidden" name="action" value={i.person_only ? 'agents_again' : 'person_only'} /><input type="hidden" name="id" value={i.id} />
                {i.person_only && <p className="akag-small">Only a person writes to them.</p>}
                <button type="submit" aria-label={`${i.person_only ? 'Let agents answer again' : 'Only a person writes to them'}, ${i.number}`}>{i.person_only ? 'Let agents answer again' : 'Only a person writes to them'}</button></form>}
              {d.admin && (i.status === 'failed' || i.status === 'handed_back') && <form action={act}><input type="hidden" name="action" value="retry" /><input type="hidden" name="id" value={i.id} /><button type="submit" aria-label={`Run again ${i.number}`}>Run again</button></form>}
            </li>))}
        </ol>)}
    </section>);
}
