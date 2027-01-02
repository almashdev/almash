import { minutes, reachWords, type ReachSettingsData } from './model.ts';

// The Admin's card for alerts that leave the app. alerts: every alert of the business ({code, label}), from app.alert_rule. act: a server action that
// passes reachForm(fd) to app.reach_set. Works with no script: one form, one button.
export interface ReachSettingsProps { s: ReachSettingsData; alerts: Array<{ code: string; label: string }>; act: (fd: FormData) => void | Promise<void>; notice?: string | null }
export function ReachSettings({ s, alerts, act, notice }: ReachSettingsProps) {
  const now = new Map(s.kinds.map((k) => [k.code, k.wait]));
  const waits: Array<[string, string]> = [['', 'App only'], ['urgent', `Urgent: ${minutes(s.urgent_min)}`], ['normal', `Normal: ${minutes(s.normal_min)}`], ['slow', `Can wait: ${minutes(s.slow_min)}`]];
  const w = s.week, sent: Array<[string, number]> = s.after_app === 'email' ? [['Handled in the app', w.app], ['Email', w.email], ['Failed', w.failed]]
    : [['Handled in the app', w.app], ['WhatsApp', w.whatsapp], ['Text', w.text], ['Failed', w.failed]];
  const num = (name: string, label: string, value: number, max: number, min = 0) => (
    <label className="rch-num"><span>{label}</span><input type="number" name={name} defaultValue={value} min={min} max={max} required inputMode="numeric" /></label>);
  return (
    <form className="rch" action={act} aria-label="Alerts outside the app">
      <div className="rch-top">
        <p className="rch-say">{reachWords(s)}</p>
        <label className="rch-on"><input type="checkbox" name="is_on" defaultChecked={s.is_on} /> On</label>
      </div>
      <dl className="rch-week">{sent.map(([k, n]) => <div key={k}><dt>{k}</dt><dd>{n}</dd></div>)}</dl>
      <p className="rch-small">The last 7 days</p>
      <fieldset><legend>Which alerts</legend>
        <ul>{alerts.map((a) => (
          <li key={a.code}><label htmlFor={`rch-${a.code}`}>{a.label}</label>
            <select id={`rch-${a.code}`} name={`kind:${a.code}`} defaultValue={now.get(a.code) ?? ''}>{waits.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></li>))}</ul>
      </fieldset>
      <details><summary>Waiting times and limit</summary>
        <div className="rch-nums">
          {num('urgent_min', 'Urgent, minutes', s.urgent_min, 120)}{num('normal_min', 'Normal, minutes', s.normal_min, 240)}{num('slow_min', 'Can wait, minutes', s.slow_min, 720)}
          {num('per_day', 'At most a day, each person', s.per_day, 100, 1)}
        </div>
      </details>
      <div className="rch-foot"><button type="submit">Save</button>{notice && <span role="status">{notice}</span>}</div>
    </form>
  );
}
