'use client';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { OUTREACH_STATUS, STEP_WORDS, factLines, factsOf, kindBadge, kindLine, kindStep, totals, waitsForPerson, type OutreachContact, type OutreachData, type OutreachKind, type OutreachLetter, type OutreachStory, type Tone } from './model.ts';

// Admin > Marketing > Outreach (REQ-162): a switch for each kind, its sample letter, who was written to, and the words. `endpoint` is the
// business route that calls outreachAction (./server.ts). Styles: @almash/kit/outreach/outreach.css.
type J = Record<string, unknown>;
type Act = (p: J, done: string) => Promise<boolean>;
const TABS = [['kinds', 'Kinds'], ['contacts', 'Who'], ['words', 'Words']] as const;
type Tab = (typeof TABS)[number][0];
const day = (iso: string | null): string => (iso ? new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const Badge = ({ t, children }: { t: Tone; children: ReactNode }) => <span className="ako-badge" data-tone={t}>{children}</span>;
const Letter = ({ l }: { l: OutreachLetter }) => <><p><strong>{l.subject}</strong></p><p className="ako-pre">{l.body}</p></>;

function Form({ fields, label, act, done, close }: { fields: Array<{ name: string; label: string; value?: string | number | null; area?: number; type?: string; min?: number; max?: number; options?: Array<[string, string]>; required?: boolean }>; label: string; act: (v: Record<string, string>) => Promise<boolean>; done?: () => void; close?: () => void }) {
  const [busy, setBusy] = useState(false);
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (busy) return;
    const v = Object.fromEntries([...new FormData(e.currentTarget).entries()].map(([k, x]) => [k, String(x)]));
    setBusy(true); const ok = await act(v); setBusy(false); if (ok) done?.();
  };
  return <form className="ako-form" onSubmit={send}>
    {fields.map((f) => <label key={f.name}>{f.label}
      {f.options ? <select name={f.name} defaultValue={String(f.value ?? '')}>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        : f.area ? <textarea name={f.name} rows={f.area} defaultValue={f.value ?? ''} required={f.required} /> : <input name={f.name} type={f.type ?? 'text'} min={f.min} max={f.max} defaultValue={f.value ?? ''} required={f.required} />}</label>)}
    <div className="ako-row"><button className="ako-main" disabled={busy}>{label}</button>{close && <button type="button" onClick={close}>Cancel</button>}</div>
  </form>;
}

function Kind({ d, k, act }: { d: OutreachData; k: OutreachKind; act: Act }) {
  const step = kindStep(d, k), [tone, word] = kindBadge(k), s = k.sample, [asks, setAsks] = useState(false);
  return <section className="ako-card" aria-labelledby={`ako-${k.kind}`}>
    <div className="ako-head"><h3 id={`ako-${k.kind}`}>{k.label}</h3><Badge t={tone}>{word}</Badge></div>
    <p className="ako-quiet">{k.enabled || k.stopped_reason ? kindLine(k) : STEP_WORDS[step]}</p>
    <details open={step === 'read' ? true : undefined}><summary>Sample letter to {s.organization}</summary>
      <div className="ako-letter"><Letter l={s.letter} />
        <p className="ako-foot">{s.footer.us_notice && <>{s.footer.us_notice}. (Only in a letter to the United States)<br /></>}You are receiving this because {s.footer.reason}.<br />{[s.footer.name, s.footer.legal_name].filter((x, i, a) => x && a.indexOf(x) === i).join(', ')}<br />{s.footer.address ?? 'No mailing address is set'}<br />{s.footer.site ?? 'No website is set'}<br />{s.footer.reach ?? 'No email address or phone number is set'}<br /><u>Unsubscribe</u></p></div>
      {k.openings.length > 1 && <p className="ako-quiet">The first line can also be: {k.openings.slice(1).join(' ')}</p>}
      <p className="ako-quiet">Without an answer, one more:</p>
      <div className="ako-letter"><Letter l={s.follow_up} /></div>
    </details>
    {k.enabled ? <div className="ako-row"><button type="button" onClick={() => act({ kind: k.kind, enabled: false }, 'Off. Nothing more is sent.')}>Switch off</button></div>
      : step === 'read' ? <div className="ako-row"><button type="button" className="ako-main" onClick={() => act({ kind: k.kind, seen: k.words }, 'Noted. You can switch it on now.')}>I have read this letter</button></div>
      : step === 'switch on' && (asks ? <Form label="Switch on" close={() => setAsks(false)} done={() => setAsks(false)} fields={[{ name: 'daily_max', label: 'At most this many letters a day', type: 'number', min: 1, max: 20, value: k.daily_max, required: true }]}
          act={(v) => act({ kind: k.kind, enabled: true, daily_max: v.daily_max }, 'On. Letters go out on working days.')} />
        : <div className="ako-row"><button type="button" className="ako-main" onClick={() => setAsks(true)}>Switch on</button></div>)}
  </section>;
}

const OUTCOMES: Array<[string, string]> = [['note', 'Only a note'], ['published', 'They published it'], ['declined', 'They said no'], ['close', 'Do not write to them']];
const READY: [string, string] = ['ready', 'Write to them: they are in Canada or the United States'];
function Contact({ c, label, save }: { c: OutreachContact; label: string; save: Act }) {
  const [open, setOpen] = useState(false), [tone, word] = OUTREACH_STATUS[c.status];
  return <li><div className="ako-head"><a href={c.page_url} target="_blank" rel="noopener noreferrer nofollow">{c.organization}</a><Badge t={tone}>{word}</Badge></div>
    <p className="ako-quiet">{[label, c.city, c.email, c.sent_at && `sent ${day(c.sent_at)}`].filter(Boolean).join(', ')}</p>
    {(c.reason || c.note) && <p>{[c.reason, c.note].filter(Boolean).join('. ')}</p>}
    {c.published_url && <p><a href={c.published_url} target="_blank" rel="noopener noreferrer nofollow">Open the article</a></p>}
    {open ? <Form label="Save" close={() => setOpen(false)} done={() => setOpen(false)} act={(v) => save({ id: c.id, ...v }, 'Saved.')}
      fields={[{ name: 'outcome', label: 'What happened', options: waitsForPerson(c) ? [READY, ...OUTCOMES] : OUTCOMES, value: waitsForPerson(c) ? READY[0] : 'note' }, { name: 'published_url', label: 'Address of the article, when it is published', type: 'url' }, { name: 'note', label: 'Note', area: 2, value: c.note }]} />
      : <div className="ako-row"><button type="button" aria-label={`Record what happened with ${c.organization}`} onClick={() => setOpen(true)}>Record</button></div>}
  </li>;
}

function Words({ k, s, act }: { k?: OutreachKind; s?: OutreachStory; act: Act }) {
  const [edit, setEdit] = useState(false), title = k ? `Letter: ${k.label}` : `Article: ${s!.title}`;
  return <section className="ako-card"><div className="ako-head"><h3>{title}</h3>{s && <Badge t={s.is_active ? 'on' : 'off'}>{s.is_active ? 'Offered' : 'Off'}</Badge>}</div>
    {edit ? <Form label="Save" close={() => setEdit(false)} done={() => setEdit(false)}
      act={(v) => act(k ? { kind: k.kind, subject: v.subject, letter: v.letter, follow_up: v.follow_up, facts: factsOf(v.facts ?? '') } : { story: s!.slug, title: v.title, pitch: v.pitch, article: v.article, good_until: v.good_until }, k ? 'Saved. Read the new sample before it goes on.' : 'Saved.')}
      fields={k ? [{ name: 'subject', label: 'Subject', value: k.subject, required: true }, { name: 'letter', label: 'Letter', area: 14, value: k.letter, required: true }, { name: 'follow_up', label: 'Follow-up', area: 7, value: k.follow_up, required: true },
          { name: 'facts', label: 'Facts, one on a line: words of the letter => the page that says it', area: 5, value: factLines(k.facts), required: true }]
        : [{ name: 'title', label: 'Title', value: s!.title, required: true }, { name: 'pitch', label: 'What it is about', area: 3, value: s!.pitch, required: true }, { name: 'article', label: 'Article', area: 14, value: s!.article, required: true },
          { name: 'good_until', label: 'Read the sources again by', type: 'date', value: s!.good_until, required: true }]} />
      : <><details><summary>{k ? k.subject : s!.pitch}</summary><p className="ako-pre">{k ? k.letter : s!.article}</p>
          <ul className="ako-facts">{k ? k.facts.map((f) => <li key={f.say}>{f.say} <span className="ako-quiet">{f.page}</span></li>) : s!.sources.map((u) => <li key={u}><a href={u} target="_blank" rel="noopener noreferrer">{u}</a></li>)}</ul></details>
        <div className="ako-row"><button type="button" aria-label={`Edit ${title}`} onClick={() => setEdit(true)}>Edit</button>
          {s && <button type="button" onClick={() => act({ story: s.slug, is_active: !s.is_active }, s.is_active ? 'Off.' : 'Offered from now on.')}>{s.is_active ? 'Stop offering it' : 'Offer it'}</button>}</div></>}
  </section>;
}

export function OutreachView({ d, tab, setTab, settings, record, said, error }: { d: OutreachData; tab: Tab; setTab: (t: Tab) => void; settings: Act; record: Act; said?: string; error?: string }) {
  const label = (x: string) => d.kinds.find((k) => k.kind === x)?.label ?? x;
  return <div className="ako">
    <div className="ako-tabs" role="group" aria-label="Outreach">{TABS.map(([t, l]) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{l}</button>)}</div>
    <p className="ako-said" role="status">{said}</p>{error && <p className="ako-bad" role="alert">{error}</p>}
    {tab === 'kinds' && <><dl className="ako-tiles">{totals(d).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {d.kinds.map((k) => <Kind key={k.kind} d={d} k={k} act={settings} />)}{!d.kinds.length && <p className="ako-quiet">No kind of letter is set up.</p>}</>}
    {tab === 'contacts' && (d.contacts.length ? <ul className="ako-list">{d.contacts.map((c) => <Contact key={c.id} c={c} label={label(c.kind)} save={record} />)}</ul> : <p className="ako-quiet">Nobody yet. The Growth agent looks for them on working days.</p>)}
    {tab === 'words' && <>{d.kinds.map((k) => <Words key={k.kind} k={k} act={settings} />)}{d.stories.map((s) => <Words key={s.slug} s={s} act={settings} />)}</>}
  </div>;
}

export function Outreach({ endpoint = '/api/staff/outreach' }: { endpoint?: string }) {
  const [d, setD] = useState<OutreachData | null>(null), [tab, setTab] = useState<Tab>('kinds'), [error, setError] = useState(''), [said, setSaid] = useState('');
  const ask = useCallback(async (body: J): Promise<{ ok: boolean; error?: string; data?: unknown }> => {
    try { return await (await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' })).json(); } catch { return { ok: false, error: 'No connection. Try again.' }; }
  }, [endpoint]);
  const load = useCallback(async () => { const r = await ask({ action: 'read' }); if (r.ok) setD(r.data as OutreachData); else setError(r.error ?? 'That did not work.'); }, [ask]);
  useEffect(() => { const t = new URLSearchParams(window.location.search).get('tab'); if (TABS.some(([x]) => x === t)) setTab(t as Tab); void load(); }, [load]);
  const act = (action: string): Act => async (p, done) => {
    setError(''); setSaid('');
    const r = await ask({ action, ...p });
    if (!r.ok) { setError(r.error ?? 'That did not work.'); return false; }
    setSaid(done); await load(); return true;
  };
  const go = (t: Tab) => { setTab(t); setError(''); setSaid(''); window.history.replaceState(null, '', `?tab=${t}`); };
  if (!d) return <div className="ako">{error ? <p className="ako-bad" role="alert">{error}</p> : <p className="ako-quiet" role="status">Loading</p>}</div>;
  return <OutreachView d={d} tab={tab} setTab={go} settings={act('settings')} record={act('record')} said={said} error={error} />;
}
