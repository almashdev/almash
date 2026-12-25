import { useState } from 'react';
import { Text, View } from 'react-native';
import { BUG_REPORT, BUG_SHOT, bugBody, bugGroup, bugQueue, bugSend, type BugArgs } from '../../bug-report/queue.ts';
import { MAX_SHOTS, MIN_HAPPENED, SEVERITIES, type Severity } from '../../bug-report/logs.ts';
import { Refused, type Finisher, type Result } from '../../uploads/core.ts';
import { MultiPhoto } from './UploadParts';
import type { AppUploads } from './uploads';
import { Button, Field, H2, Note, P } from './ui';
import { space, type, useTheme } from './theme';

// Report a bug in the phone app: the website's form (bug-report/BugReport.tsx) with the app's own fields. With the brand's queue
// (`uploads`) up to six pictures from one pick go out in the background and the person moves on; without it, or signed out of
// it, the report goes in words. The route is the website's (bug-report/route.ts) on the app's API.
/** POSTs the report and answers what the server said. `null` status: no connection. */
export type SendBug = (report: Record<string, unknown>) => Promise<{ ok: true; number?: string | null } | { ok: false; message: string; /** no connection, or a busy server: worth another try */ again?: boolean }>;
const post = async (send: SendBug, args: BugArgs, shots: Result[]): Promise<string | null> => {
  const r = await send(bugBody(args, shots));
  if (r.ok) return r.number ?? null;
  throw r.again ? new Error('busy') : new Refused(r.message);
};
/** The queue's save for the app: `finishers: { 'bug-report': bugReportFinisher(sendBug) }`, beside `'bug-shot': appSender({ url, getToken, field: 'shot' })`. */
export const bugReportFinisher = (send: SendBug): Finisher => async (args, shots) => { await post(send, args as BugArgs, shots); };
/** For a route of the app's API that takes a form with `report` in it, as the website's does. */
export const sendBugForm = (url: string, getToken: () => Promise<string | null>, headers: () => Record<string, string> = () => ({})): SendBug => async (report) => {
  const fd = new FormData();
  fd.append('report', JSON.stringify(report));
  try {
    const token = await getToken();
    const r = await fetch(url, { method: 'POST', body: fd, headers: { accept: 'application/json', ...headers(), ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string; data?: { number?: string } } | null;
    if (r.ok && j?.ok) return { ok: true, number: j.data?.number };
    return { ok: false, message: j?.message ?? j?.error ?? 'The report was not sent. Try again.', again: r.status === 429 || r.status >= 500 };
  } catch (e) { return e instanceof Refused ? { ok: false, message: e.message } : { ok: false, message: 'No connection. Check your signal and try again.', again: true }; }
};
const uuid = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

export function BugReport({ portal, page, send, uploads, context = {}, onMine, mineHref = '' }: {
  portal: string; /** the screen it is about */ page: string; send: SendBug; uploads?: AppUploads;
  /** the app's version, the phone and its system: no names */
  context?: Record<string, string | number | boolean>;
  /** opens the person's own reports; `mineHref` is where the tray's Open goes */
  onMine?: () => void; mineHref?: string;
}) {
  const { c, look } = useTheme();
  const [key, setKey] = useState(uuid);
  const [v, setV] = useState({ happened: '', expected: '', steps: '' });
  const [severity, setSeverity] = useState<Severity | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ number: string | null; waits: number } | null>(null);
  const box = bugQueue(uploads), group = bugGroup(key), short = MIN_HAPPENED - v.happened.trim().length;
  const go = async () => {
    if (short > 0) return setError(`Describe what happened in at least ${MIN_HAPPENED} characters.`);
    if (!severity) return setError('Choose how bad it is.');
    const how = box ? bugSend(box, group) : 'now';
    if (how === 'stuck') return setError('A picture was not sent. Retry it or remove it, then send the report.');
    setBusy(true); setError(null);
    const args: BugArgs = { ...v, severity, portal, page, group: key, logs: [], context: { ...context, capture: box?.group(group).length ? 'upload' : 'none' } };
    const done = (number: string | null, waits: number) => { setSent({ number, waits }); setV({ happened: '', expected: '', steps: '' }); setSeverity(null); setKey(uuid()); };
    const later = (say: string) => {
      const n = box?.unsent(group) ?? 0;
      if (box?.finishWhenSent({ group, kind: BUG_REPORT, args, label: 'Your bug report', href: mineHref })) done(null, Math.max(1, n)); else setError(say);
    };
    try {
      if (how === 'later') later('Sign in again, then send the report.');
      else { const number = await post(send, args, box?.results(group) ?? []); box?.clear(group); done(number, 0); }
    } catch (e) { if (e instanceof Refused) setError(e.message); else later('The report was not sent (no connection). Try again.'); } finally { setBusy(false); }
  };
  if (sent) return (
    <View style={{ gap: space.m }}>
      <H2>{sent.waits ? 'Thank you: your report is on its way' : sent.number ? `Thank you: ${sent.number} is sent` : 'Thank you: your report is sent'}</H2>
      <P>{sent.waits ? 'It goes by itself as soon as its pictures and a connection are there. You can carry on.' : 'The Admins see it with the screen it is about.'}</P>
      {onMine ? <Button title="My bug reports" onPress={onMine} /> : null}
      <Button kind="quiet" title="Report another" onPress={() => setSent(null)} />
    </View>
  );
  return (
    <View style={{ gap: space.m }}>
      <Field label="What happened?" value={v.happened} onChangeText={(happened) => setV((x) => ({ ...x, happened }))} multiline maxLength={4000} placeholder="What you did and what you saw" />
      <P quiet>{short > 0 ? `${short} more characters` : 'Thank you'}</P>
      <Field label="What did you expect?" value={v.expected} onChangeText={(expected) => setV((x) => ({ ...x, expected }))} multiline maxLength={2000} />
      <Field label="Steps to make it happen again (optional)" value={v.steps} onChangeText={(steps) => setV((x) => ({ ...x, steps }))} multiline maxLength={4000} />
      <View accessibilityRole="radiogroup" accessibilityLabel="How bad is it?" style={{ gap: space.s }}>
        <Text style={[look.strong, { color: c.text2, fontSize: type.small }]}>How bad is it?</Text>
        {SEVERITIES.map(([k, l]) => <Button key={k} title={l} label={severity === k ? `${l}, chosen` : l} kind={severity === k ? 'primary' : 'quiet'} onPress={() => setSeverity(k)} />)}
      </View>
      {box ? <MultiPhoto box={box} group={group} sender={BUG_SHOT} args={{ group: key, kind: 'upload' }} label={`Pictures (${MAX_SHOTS} at most)`} hint="Choose as many as you like at once." max={MAX_SHOTS} maxMb={5} camera={false} chooseLabel="Add pictures" /> : null}
      {error ? <Note kind="bad">{error}</Note> : null}
      <Button title="Send report" busy={busy} onPress={go} />
    </View>
  );
}
