import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { PullActionsList } from './PullActions';
import type { Act, ActResult, ViewDoc } from '../view';
import { Blocks, confirmAct, type CustomBlocks, type Run } from './Blocks';
import { Button, Field, Note, Sheet, Skeleton } from './ui';
import { space, useTheme } from './theme';
import { query } from '../api-core';
import type { Answer, createClient } from '../api-core';
import { hasFile } from '../files-logic';
import { saveAndShare } from './files';

type Views = ReturnType<typeof createClient>;
const split = (to: string) => { const i = to.indexOf('?'); return i < 0 ? { path: to, query: '' } : { path: to.slice(0, i), query: to.slice(i + 1) }; };

// The one screen every website page and portal screen renders through (REQ-094): it asks /api/m/v1/v/<path>, draws the
// answer with the app's own components, refreshes by pulling down, searches on a short pull, opens the actions tray on a
// longer pull, reloads itself on live lists, and shows loading, empty, error and offline states.
/** `views` is the brand's api client (createClient), `go` opens an in-app route or an outside link. `upload` (createUpload in
 *  ./files) sends a form with a picked file as multipart; `startHandoff` (createHandoff in ./handoff) opens a hand-off through
 *  the phone's browser. A brand without files or hand-offs leaves them out; a file answer is saved and shared either way. */
export function ViewScreen({ path, extra, views, go, upload, startHandoff, custom }: {
  /** Brand parts for `custom` blocks, by key. */
  custom?: CustomBlocks;
  path: string; extra?: Record<string, string>; views: Views; go: (to: string) => void;
  upload?: (pathAndQuery: string, values: Record<string, unknown>) => Promise<Answer<ActResult>>;
  startHandoff?: (h: NonNullable<ActResult['handoff']>) => Promise<{ ok: boolean; message?: string }>;
}) {
  const { c } = useTheme();
  const { path: p, query: q0 } = split(path);
  const [doc, setDoc] = useState<ViewDoc | null>(null);
  const [err, setErr] = useState<{ text: string; offline: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [find, setFind] = useState(false);
  const [term, setTerm] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const qs = useRef(new URLSearchParams(q0));
  const load = useCallback(async () => {
    const r = await views.get<ViewDoc>(`/v${p}${query({ ...Object.fromEntries(qs.current), ...extra })}`);
    if (r.ok) { setDoc(r.data); setErr(null); } else setErr({ text: r.error, offline: r.code === 'offline' });
  }, [p, extra, views]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useEffect(() => { if (!doc?.live) return; const t = setInterval(load, doc.live * 1000); return () => clearInterval(t); }, [doc?.live, load]);

  const run: Run = async (a: Act, values = {}) => {
    if (!(await confirmAct(a))) return { ok: false };
    setBusy(true);
    const url = `/v${p}${query({ ...Object.fromEntries(qs.current), act: a.act })}`, body = { ...a.params, ...values };
    // a form with a picked file goes as multipart; a file answer is saved and shared; a hand-off opens the phone's browser
    const r = upload && hasFile(body) ? await upload(url, body) : await views.post<ActResult>(url, body);
    const side = r.ok && r.data.file ? await saveAndShare(r.data.file) : r.ok && r.data.handoff ? await (startHandoff?.(r.data.handoff) ?? Promise.resolve({ ok: false, message: 'This app build cannot open that. Update the app.' })) : null;
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return { ok: false, message: r.error }; }
    if (side) { if (!side.ok) setMsg({ ok: false, text: side.message ?? 'That did not work. Try again.' }); return { ok: side.ok, message: side.message }; }
    if (r.data.message) setMsg({ ok: true, text: r.data.message });
    if (r.data.to) go(r.data.to); else if (r.data.reload !== false) await load();
    return { ok: true, message: r.data.message };
  };
  const onAction = (id: string) => {
    const a = doc?.pull?.find((x) => x.id === id);
    if (!a) return;
    if (a.act) run(a.act); else if (a.to) go(a.to);
  };
  if (!doc) return (
    <View style={{ flex: 1, backgroundColor: c.bg, padding: space.l, gap: space.m }}>
      {err ? <><Note kind="bad">{err.text}</Note><Button title={err.offline ? 'Try again' : 'Reload'} onPress={load} /></> : <Skeleton lines={6} />}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList
        data={[...(doc.title ? [{ t: 'h1', text: doc.title } as const] : []), ...doc.blocks]}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item }) => <View style={{ paddingHorizontal: space.l, paddingVertical: space.s }}><Blocks blocks={[item]} go={go} run={run} busy={busy} custom={custom} /></View>}
        actions={(doc.pull ?? []).map((a) => ({ id: a.id, label: a.label }))}
        onAction={onAction}
        onRefresh={load}
        hasSearch={!!doc.search}
        onSearch={() => setFind(true)}
        header={err ? <View style={{ padding: space.l }}><Note kind="bad">{err.offline ? 'You are offline. Showing the last answer.' : err.text}</Note></View> : msg ? <View style={{ padding: space.l }}><Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note></View> : null}
        contentContainerStyle={{ paddingBottom: space.xl }}
      />
      <Sheet open={find} onClose={() => setFind(false)} title="Search">
        <Field label="Search" value={term} onChangeText={setTerm} returnKeyType="search" onSubmitEditing={() => { qs.current.set('q', term); setFind(false); load(); }} />
        <Button title="Search" onPress={() => { qs.current.set('q', term); setFind(false); load(); }} />
        {term ? <Button kind="quiet" title="Clear" onPress={() => { qs.current.delete('q'); setTerm(''); setFind(false); load(); }} /> : null}
      </Sheet>
    </View>
  );
}
