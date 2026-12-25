import { phoneText } from '@/lib/ui/format';
import { TEXTS } from '@/lib/phone/missed-reply';
import { Act } from './Act';
import { NO_AUTO, type NoAuto } from './PhoneThread';
import { Badge, Card, More } from './ui';

// The Phone page's missed-call card (0037): what happens by itself, in plain words. Everyone on the line reads it; the owner has
// the two switches. Every text that can go is listed, so nobody turns texts on without having read them.
export type MissedSettings = { alerts: boolean; texts: boolean; hours: { from?: string; to?: string } | null; on_shift: string[]; never: Array<{ id: string; number: string; reason: NoAuto }> };

const hour = (t: string) => { const [h = 0, m = 0] = t.split(':').map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'a.m.' : 'p.m.'}`; };

export function MissedCalls({ m, owner }: { m: MissedSettings; owner: boolean }) {
  const hours = `${hour(m.hours?.from ?? '09:00')} to ${hour(m.hours?.to ?? '21:00')} Toronto time`;
  const one = `one text a day per number, ${hours}, signed by the person on shift`;
  return (
    <Card title="Missed calls" id="missed-calls" testId="missed-calls">
      <ul className="h-list small">
        <li data-testid="missed-alerts">
          <span style={{ flex: '1 1 220px' }}><b>Alert staff at once</b> <Badge s={m.alerts ? 'open' : 'ended'}>{m.alerts ? 'On' : 'Off'}</Badge><br />
            When a voicemail says accident, locked out, stranded or no show, or on a third call in two hours. Goes to {m.on_shift.length ? `everyone on shift (now ${m.on_shift.join(', ')})` : 'the owner now, because nobody is on shift'}.</span>
          {owner && <Act action="missed.set" payload={{ what: 'alerts', on: !m.alerts }} label={m.alerts ? 'Turn alerts off' : 'Turn alerts on'} done="Saved."
            confirm={m.alerts ? 'Nobody is told at once any more. A missed call shows under Unanswered after 10 minutes.' : undefined} />}
        </li>
        <li data-testid="missed-texts">
          <span style={{ flex: '1 1 220px' }}><b>Text missed callers automatically</b> <Badge s={m.texts ? 'open' : 'ended'}>{m.texts ? 'On' : 'Off'}</Badge><br />
            {m.texts ? `Callers get ${one}.` : `Off: no caller gets an automatic text. When on: ${one}.`}</span>
          {owner && <Act action="missed.set" payload={{ what: 'texts', on: !m.texts }} label={m.texts ? 'Turn texts off' : 'Turn texts on'} done="Saved."
            confirm={m.texts ? undefined : `Missed callers will get ${one}. Nobody reads a text before it goes. Read the texts below first.`} />}
        </li>
      </ul>
      <More label="The texts callers can get" testId="missed-words">
        <ul className="h-list small">{Object.entries(TEXTS).map(([k, t]) => <li key={k}><span><b>{t.when}</b><br />{t.text}</span></li>)}</ul>
      </More>
      <More label={`Numbers that never get one (${m.never.length})`} testId="missed-never">
        <p className="small muted">Staff, suppliers and anyone who texted STOP are left out already.</p>
        {m.never.length > 0 && <ul className="h-list small">{m.never.map((n) => (
          <li key={n.id}><span><span className="mono">{phoneText(n.number)}</span> {n.reason}</span><Act action="phone.no_auto" payload={{ number: n.number, on: false }} label="Take off" done="Removed." /></li>))}</ul>}
        <Act action="phone.no_auto" payload={{ on: true }} label="Add a number" fields={[{ name: 'number', label: 'Phone number', type: 'tel', required: true },
          { name: 'reason', label: 'Why', type: 'select', options: NO_AUTO, required: true }]} done="Added." />
      </More>
    </Card>
  );
}
