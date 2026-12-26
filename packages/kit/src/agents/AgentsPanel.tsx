import { STATUS_WORDS, SOURCE_WORDS, agentState, changeLines, toolWords, type AgentChange, type AgentOverview } from './model.ts';

// REQ-050: the Agents page, one for Admin and staff. Staff ask an agent and see their own requests; an Admin sees every agent, what
// waits, what each run did, and switches agents on or off. A server component: `act` is the brand's server action, which passes
// deskAction(fd) to app.agent_desk_do as the signed-in person and shows a refusal in `notice`. The brand gives its colours (--akag-*).
const day = (at: string, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(at));

const FIRST = 8;
/** What each agent changed, and its undo, for an Admin. */
function AgentChanges({ did, act, label, timeZone }: { did: AgentChange[]; act: (fd: FormData) => Promise<void>; label: (role: string) => string; timeZone: string }) {
  const list = (part: AgentChange[]) => (
    <ol className="akag-items">{/* order: newest first, the database's */}
      {part.map((c) => {
        const what = toolWords(c.tool);
        return (
          <li key={c.id} className="akag-card" data-testid="agent-change">
            <p className="akag-small">{label(c.role)}, {day(c.at, timeZone)}, {c.number}</p>
            <h3>{what}{c.label && <>: {c.path ? <a href={c.path}>{c.label}</a> : c.label}</>}</h3>
            {changeLines(c, (iso) => day(iso, timeZone)).map((x) => <p key={x}>{x}</p>)}
            {c.undone ? <p className="akag-small">Undone{c.undone.by ? ` by ${c.undone.by}` : ''}, {day(c.undone.at, timeZone)}</p>
              : c.why ? <p className="akag-small">No undo: {c.why.charAt(0).toLowerCase() + c.why.slice(1)}.</p>
              : <details><summary>Undo</summary>
                  <form action={act}><input type="hidden" name="action" value="undo" /><input type="hidden" name="id" value={c.id} />
                    <p>This puts back what it was before.</p><button type="submit" aria-label={`Undo ${what}${c.label ? `, ${c.label}` : ''}`}>Undo it</button></form></details>}
          </li>);
      })}
    </ol>);
  return <>
    <h2>What the agents changed</h2>
    {did.length === 0 ? <p className="akag-empty">No changes yet.</p> : list(did.slice(0, FIRST))}
    {did.length > FIRST && <details><summary>Show {did.length - FIRST} older changes</summary>{list(did.slice(FIRST))}</details>}
  </>;
}

export function AgentsPanel({ d, act, notice, timeZone = 'America/Toronto' }: { d: AgentOverview; act: (fd: FormData) => Promise<void>; notice?: { text: string; bad?: boolean } | null; timeZone?: string }) {
  const on = d.roles.filter((r) => r.enabled), label = (role: string) => d.roles.find((r) => r.role === role)?.label ?? role;
  return (
    <section className="akag" data-testid="agents" aria-label="Agents">
      {notice && <p className={`akag-note${notice.bad ? ' akag-note--bad' : ''}`} role={notice.bad ? 'alert' : 'status'}>{notice.text}</p>}
      <p className="akag-lead">Each agent works in one staff role. It answers from our records, previews every change first, and gives a person anything about money, access or an upset customer.</p>
      {on.length === 0 ? <p className="akag-empty">No agent is switched on. {d.admin ? 'Switch one on below when it has passed its academy.' : 'An Admin switches them on.'}</p> : (
        <form action={act} className="akag-card akag-ask">
          <h2>Ask an agent</h2>
          <input type="hidden" name="action" value="ask" />
          <label>Agent<select name="role" required>{on.map((r) => <option key={r.role} value={r.role}>{r.label}</option>)}</select></label>
          <label>What should it do<input name="title" required minLength={3} maxLength={200} autoComplete="off" /></label>
          <label>Details (optional)<textarea name="detail" rows={3} maxLength={4000} /></label>
          <button type="submit">Ask</button>
        </form>)}
      <ul className="akag-roles">
        {d.roles.map((r) => (
          <li key={r.role} className="akag-card" data-testid={`agent-${r.role}`}>
            <h2>{r.label}</h2>
            <p className={`akag-state${r.enabled && r.academy.trained ? ' akag-state--on' : ''}`}>{agentState(r)}</p>
            <p className="akag-small">Last 7 days: {r.done_7d} done, {r.handed_back_7d} given to a person, {r.failed_7d} failed.{r.waiting !== null && ` Waiting now: ${r.waiting}.`}{r.preview_only && ' It prepares changes and never makes them.'}</p>
            {d.admin && <>
              <form action={act}><input type="hidden" name="action" value="switch" /><input type="hidden" name="role" value={r.role} /><input type="hidden" name="on" value={String(!r.enabled)} />
                <button type="submit" disabled={!r.enabled && !(r.has_key && r.academy.trained)} aria-label={`Switch ${r.enabled ? 'off' : 'on'} the ${r.label} agent`}>Switch {r.enabled ? 'off' : 'on'}</button></form>
              <details><summary>Extra instructions</summary>
                <form action={act}><input type="hidden" name="action" value="note" /><input type="hidden" name="role" value={r.role} />
                  <label>For the {r.label} agent<textarea name="note" rows={4} maxLength={2000} defaultValue={r.note ?? ''} /></label><button type="submit">Save</button></form></details>
            </>}
          </li>))}
      </ul>
      {d.admin && d.did && <AgentChanges did={d.did} act={act} label={label} timeZone={timeZone} />}
      <h2>{d.admin ? 'What the agents did' : 'Your requests, and what your agent gave to a person'}</h2>
      {d.items.length === 0 ? <p className="akag-empty">Nothing yet.</p> : (
        <ol className="akag-items">
          {d.items.map((i) => (
            <li key={i.id} className="akag-card">
              <p className="akag-small">{i.number}, {label(i.role)}, {SOURCE_WORDS[i.source]}{i.asked_by ? ` (${i.asked_by})` : ''}, {day(i.finished_at ?? i.created_at, timeZone)}</p>
              <h3>{i.title}</h3>
              <p><strong className={`akag-status akag-status--${i.status}`}>{STATUS_WORDS[i.status]}</strong>{i.outcome && <> {i.outcome}</>}</p>
              {i.calls && i.calls.length > 0 && <details><summary>{i.calls.length} steps</summary><ol className="akag-calls">{i.calls.map((c, n) => <li key={n}>{c.tool.replace(/_/g, ' ')}: {c.state}</li>)}</ol></details>}
              {(i.status === 'queued' || i.status === 'running') && <form action={act}><input type="hidden" name="action" value="cancel" /><input type="hidden" name="id" value={i.id} /><button type="submit" aria-label={`Cancel ${i.number}`}>Cancel</button></form>}
              {d.admin && (i.status === 'failed' || i.status === 'handed_back') && <form action={act}><input type="hidden" name="action" value="retry" /><input type="hidden" name="id" value={i.id} /><button type="submit" aria-label={`Run again ${i.number}`}>Run again</button></form>}
            </li>))}
        </ol>)}
    </section>);
}
