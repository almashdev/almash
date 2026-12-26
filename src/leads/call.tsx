import { CALL_TAPS } from './model.ts';

// The result of a call in one tap (REQ-112). A server component for the lead's page, beside the call button: each button is one submit of
// the brand's own server action, which passes callTap(fd) to app.lead_outcome. The note comes first, because a tap sends at once. Only on a lead
// that is open: a result opens a won or lost one again.
export function CallResult({ id, act, hidden }: { id: string; act: (fd: FormData) => Promise<void>; hidden?: Record<string, string> }) {
  return (
    <form action={act} className="akcr" data-testid="call-result">
      <input type="hidden" name="id" value={id} />
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <fieldset><legend>How did the call go?</legend>
        {/* Enter in the note would press the first button: a disabled one stops it (HTML, implicit submission) */}
        <button type="submit" disabled hidden />
        <label>Note (optional, before you tap)<input name="note" maxLength={1500} autoComplete="off" /></label>
        <div className="akcr-taps">{CALL_TAPS.map((t) => <button key={t.key} type="submit" name="tap" value={t.key}><b>{t.label}</b><span>{t.next}</span></button>)}</div>
      </fieldset>
    </form>);
}
