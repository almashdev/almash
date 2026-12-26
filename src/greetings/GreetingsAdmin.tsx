import { greetingDay, type GreetingList } from './model.ts';

type Action = (f: FormData) => void | Promise<void>;
/** Admin: every holiday, the next first, with its words and the gift (REQ-132). `save` is a server action that checks the Admin
 *  and calls app.greeting_save(greetingForm(f)). Without it (another role) the list is read only. */
export function GreetingsAdmin({ data, save, codes = true, points = true }: { data: GreetingList; save?: Action; codes?: boolean; points?: boolean }) {
  const s = data.settings;
  const gift = [codes && s.discount_bps ? `${s.discount_bps / 100}% off, up to $${s.max_discount_cents / 100}, for ${s.valid_days} days` : '', points && s.points ? `${s.points} points` : ''].filter(Boolean).join(', plus ');
  return (
    <section className="hgr" aria-labelledby="hgr-title" data-on={s.enabled}>
      <div className="hgr__head"><h2 id="hgr-title">Holiday greetings</h2><span className="hgr__state">{s.enabled ? 'On' : 'Off'}</span></div>
      <p className="hgr__sum">{gift ? `The gift: ${gift}.` : 'Words only, no gift.'}</p>
      {save ? (
        <details className="hgr__edit"><summary>Change the gift</summary>
          <form action={save}>
            <label className="hgr__check"><input type="checkbox" name="enabled" defaultChecked={s.enabled} /> Send a greeting on each holiday</label>
            {codes ? <>
              <label>Percent off<input name="discount" type="number" inputMode="decimal" min={0} max={20} step={0.5} defaultValue={s.discount_bps / 100} required /></label>
              <label>Most it takes off ($)<input name="most" type="number" inputMode="decimal" min={1} max={500} defaultValue={s.max_discount_cents / 100} required /></label>
              <label>Days the code works<input name="days" type="number" inputMode="numeric" min={1} max={60} defaultValue={s.valid_days} required /></label>
            </> : null}
            {points ? <label>Points<input name="points" type="number" inputMode="numeric" min={0} max={1000} defaultValue={s.points} required /></label> : null}
            <button type="submit" className="btn btn--sm">Save</button>
          </form>
        </details>
      ) : null}
      <ul className="hgr__list">{data.rows.map((r) => (
        <li key={r.code} data-holiday={r.code}>
          <div className="hgr__row">
            <span><b>{r.name}</b><small>{r.greeting}{r.solemn ? ', words only' : ''}</small></span>
            <span className="hgr__when">{r.next_on ? greetingDay(r.next_on) : 'No date'}<small>{!r.enabled ? 'Off' : r.last ? `Last: ${r.last.queued} of ${r.last.people} people` : 'Not sent yet'}</small></span>
          </div>
          {save ? (
            <details className="hgr__edit"><summary aria-label={`Edit ${r.name}`}>Edit</summary>
              <form action={save}>
                <input type="hidden" name="code" value={r.code} />
                <label>Greeting (the subject)<input name="greeting" defaultValue={r.greeting} minLength={3} maxLength={80} required /></label>
                <label className="hgr__wide">Message<textarea name="message" rows={3} defaultValue={r.message} minLength={10} maxLength={400} required /></label>
                {r.next_on ? <label>Next day (7 days either way)<input name="next_on" type="date" defaultValue={r.next_on} required /></label> : null}
                <label className="hgr__check"><input type="checkbox" name="enabled" defaultChecked={r.enabled} /> Send this greeting</label>
                <button type="submit" className="btn btn--sm">Save</button>
              </form>
            </details>
          ) : null}
        </li>
      ))}</ul>
    </section>
  );
}
