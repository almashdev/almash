'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { openPdf, readPages } from '../sign-docs/pdf-view.ts';
import { post } from '../sign-docs/post.ts';
import { ANSWERS, bestText, CURRENCIES, fillRead, gapText, missing, NEW, priceText, quotePayload, startVals, supplierKey, termLabel, TERMS, totalText, type Quote, type QuoteBoard, type QuoteItem, type QuoteStart, type QuoteSupplier, type QuoteWords, type Vals } from './model.ts';
import { readQuote } from './read.ts';

// Supplier quotes side by side (reference platform REQ-1340). Nothing here orders or pays: it compares, and a person confirms.
const today = () => new Intl.DateTimeFormat('sv-SE').format(new Date());
const day = (iso: string) => new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
const kindOf = (words: QuoteWords, k: string) => words.kinds.find(([x]) => x === k)?.[1] ?? 'Other';

/** One save of this page: busy, a refusal in plain words, and the page fresh after it. */
function useSave(words: QuoteWords, done?: () => void) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState('');
  return { busy, error, setError, async save(body: object | FormData) {
    if (busy) return;
    setBusy(true); setError('');
    const r = await post(words.api, body);
    setBusy(false);
    if (r.ok) done?.(); else setError(r.message);
    router.refresh();   // after a refusal too: somebody else may have changed it
  } };
}
const Said = ({ error }: { error: string }) => (error ? <p role="alert" className="sd-bad">{error}</p> : null);
const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="sd-field">{label}{children}</label>;
/** The keyboard goes into a form that opens, and back to its button when it closes. */
function useFocus(on: boolean) {
  const box = useRef<HTMLDivElement>(null), back = useRef<HTMLButtonElement>(null), was = useRef(on);
  useEffect(() => { if (on !== was.current) (on ? box.current?.querySelector<HTMLElement>('input, select, textarea, button') : back.current)?.focus(); was.current = on; }, [on]);
  return { box, back };
}
/** A form that opens in place and closes when it is saved. */
function Open({ label, quiet, children, testId }: { label: ReactNode; quiet?: boolean; children: (close: () => void) => ReactNode; testId?: string }) {
  const [on, setOn] = useState(false), { box, back } = useFocus(on);
  return on ? <div ref={box} className="sq-form" data-testid={testId && `${testId}-form`}>{children(() => setOn(false))}<button type="button" className="sd-link" onClick={() => setOn(false)}>Close</button></div>
    : <button ref={back} type="button" className={quiet ? 'sd-link' : 'sd-btn sd-quiet'} onClick={() => setOn(true)} data-testid={testId}>{label}</button>;
}

// ---------------------------------------------------------------- what we want
/** What we want prices for: new, or changed. `start` opens it filled in, for an order or a job. */
export function QuoteItemForm({ words, item, start, done }: { words: QuoteWords; item?: QuoteItem; start?: QuoteStart; done?: () => void }) {
  const { busy, error, save } = useSave(words, done), [work, setWork] = useState(item?.work ?? start?.work ?? words.buys === 'work'), [rev] = useState(item?.rev);
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), t = (k: string) => String(f.get(k) ?? '');
    void save({ what: 'item', ...(item ? { id: item.id, rev } : { about_kind: start?.about_kind, about_ref: start?.about_ref }), title: t('title'), spec: t('spec'), work, ...(work ? {} : { quantity: t('quantity') }), requested: f.get('requested') === 'on' });
  };
  return (
    <form className="sd-stack" onSubmit={send}>
      {words.buys === 'both' && !item?.quotes.length && <div className="sd-tabs" role="group" aria-label="What we need"><button type="button" aria-pressed={!work} onClick={() => setWork(false)}>Something to buy</button><button type="button" aria-pressed={work} onClick={() => setWork(true)}>Work to be done</button></div>}
      <div className="sd-two">
        <Field label={work ? 'The work' : 'The product'}><input name="title" required minLength={2} maxLength={200} defaultValue={item?.title ?? start?.title} /></Field>
        {!work && <Field label="How many we want"><input name="quantity" type="number" min={1} step={1} inputMode="numeric" defaultValue={item?.quantity ?? start?.quantity ?? ''} /></Field>}
      </div>
      <Field label={work ? 'What it includes' : 'What it must be'}><textarea name="spec" rows={2} maxLength={2000} defaultValue={item?.spec ?? start?.spec ?? ''} /></Field>
      <label className="sd-check"><input type="checkbox" name="requested" defaultChecked={item?.requested ?? true} /><span>We asked for this. Leave it empty when a supplier offered it on their own.</span></label>
      <Said error={error} />
      <button className="sd-btn" disabled={busy}>{busy ? 'Saving' : item ? 'Save' : 'Add it'}</button>
    </form>
  );
}

// ---------------------------------------------------------------- one quote
function QuoteForm({ words, item, quote, suppliers, done }: { words: QuoteWords; item: QuoteItem; quote: Quote | null; suppliers: QuoteSupplier[]; done: () => void }) {
  const { busy, error, setError, save } = useSave(words, done), id = useId();
  const [base] = useState<Vals>(() => startVals(quote)), [rev] = useState(quote?.rev), [v, setV] = useState<Vals>(base), [asked, setAsked] = useState<string[]>(quote?.asked ?? []), [text, setText] = useState(''), [file, setFile] = useState<File | null>(null);
  const [reading, setReading] = useState(false), [notes, setNotes] = useState<string[]>([]), touched = useRef(new Set<string>());
  const set = (k: string, x: string) => { touched.current.add(k); setV((o) => ({ ...o, [k]: x })); };
  const bind = (k: string) => ({ value: v[k] ?? '', onChange: (e: { target: { value: string } }) => set(k, e.target.value) });
  const read = (t: string) => { const r = readQuote(t, { today: today(), suppliers, work: item.work }); setV((o) => fillRead(o, r, suppliers, touched.current, base)); setNotes(r.problems); };
  async function pick(f: File | undefined) {
    if (!f) return;
    setFile(f); setNotes([]); setError('');
    if (f.type !== 'application/pdf') { setNotes(['The picture is kept with the quote. Type the price from it.']); return }
    setReading(true);
    try {
      const pages = await readPages(await openPdf(f)), rows: string[] = [];
      for (const p of pages) {
        const at = new Map<number, typeof p.items>();
        for (const i of p.items) { const y = [...at.keys()].find((k) => Math.abs(k - i.y) < 3) ?? i.y; at.set(y, [...(at.get(y) ?? []), i]); }
        rows.push(...[...at].sort(([a], [b]) => b - a).map(([, l]) => l.sort((a, b) => a.x - b.x).map((i) => i.str).join(' ')));
      }
      const t = rows.join('\n').slice(0, 20000);
      if (t.trim().length < 20) setNotes(['This PDF is a picture, so nothing was read. It is kept with the quote: type the price from it.']); else { setText(t); read(t); }
    } catch { setNotes(['The PDF was not read. It is kept with the quote: type the price from it.']); } finally { setReading(false); }
  }
  const send = (e: FormEvent) => {
    e.preventDefault();
    const p = quotePayload(v, { item: item.id, quote: quote?.id ?? null, rev, asked, work: item.work, source: text });
    if (quote && !text) delete p.source_text;
    if (!file) { void save({ what: 'quote', ...p }); return }
    const f = new FormData(); f.set('quote', JSON.stringify(p)); f.set('file', file); void save(f);
  };
  const empty = missing(v, item.work), kinds = words.kinds.map(([k, l]) => [k, l, suppliers.filter((s) => s.kind === k)] as const).filter(([, , l]) => l.length), rest = suppliers.filter((s) => !words.kinds.some(([k]) => k === s.kind));
  return (
    <form className="sd-stack" onSubmit={send} data-testid="quote-form">
      <div className="sd-two">
        <Field label="Their file, PDF or picture"><input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => void pick(e.target.files?.[0])} /></Field>
        <div className="sd-field"><label htmlFor={`${id}t`}>Or paste their email or chat</label><textarea id={`${id}t`} rows={2} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="button" className="sd-link" disabled={!text.trim() || reading} onClick={() => read(text)}>{reading ? 'Reading' : 'Fill in the form from it'}</button></div>
      </div>
      {notes.length > 0 && <ul className="sd-wrong" role="status">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      {quote ? <p><strong>{quote.supplier}</strong></p> : (
        <div className="sd-two">
          <Field label="Supplier"><select required {...bind('supplier')}><option value="">Choose</option>
            {kinds.map(([k, l, list]) => <optgroup key={k} label={l}>{list.map((s) => <option key={supplierKey(s)} value={supplierKey(s)}>{s.name}</option>)}</optgroup>)}
            {rest.length > 0 && <optgroup label="Other">{rest.map((s) => <option key={supplierKey(s)} value={supplierKey(s)}>{s.name}</option>)}</optgroup>}
            <option value={NEW}>A new supplier</option></select></Field>
          {v.supplier === NEW && <><Field label="Their name"><input required minLength={2} maxLength={160} {...bind('name')} /></Field>
            <Field label="Kind of supplier"><select required {...bind('kind')}><option value="">Choose</option>{words.kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}<option value="other">Other</option></select></Field></>}
        </div>)}
      <div className="sd-two">
        <Field label={item.work ? 'Price for the whole job, before tax' : 'Price for one, before tax'}><input inputMode="decimal" type="number" min={0} step="any" {...bind('unit_price')} /></Field>
        <Field label="Currency"><select required={!!v.unit_price} {...bind('currency')}><option value="">Choose</option>{[...new Set([...(words.currencies ?? CURRENCIES), ...(v.currency ? [v.currency] : [])])].map((c) => <option key={c}>{c}</option>)}</select></Field>
        {!item.work && <Field label="What the price includes"><select {...bind('price_terms')}><option value="">Not said</option>{TERMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
        {!item.work && <Field label="Smallest order"><input type="number" min={1} step={1} inputMode="numeric" {...bind('moq')} /></Field>}
        <Field label="How long it takes"><input maxLength={200} {...bind('lead_time')} /></Field>
        <Field label="Day of the quote"><input type="date" {...bind('quoted_on')} /></Field>
        <Field label="Price holds until"><input type="date" {...bind('valid_until')} /></Field>
        {!item.work && <><Field label="Shipping"><input maxLength={500} {...bind('shipping')} /></Field><Field label="Samples"><input maxLength={500} {...bind('samples')} /></Field></>}
        <Field label="Takes a card"><select {...bind('card')}>{ANSWERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Other ways to pay"><input maxLength={300} {...bind('other_payment')} /></Field>
        <Field label="Link"><input type="url" maxLength={1000} placeholder="https://" {...bind('link')} /></Field>
      </div>
      <Field label="Notes"><textarea rows={2} maxLength={2000} {...bind('notes')} /></Field>
      {empty.length > 0 && <fieldset className="sq-asked"><legend>Asked them, no answer yet</legend>{empty.map(([k, l]) => <label className="sd-check" key={k}><input type="checkbox" checked={asked.includes(k)} onChange={(e) => setAsked((a) => (e.target.checked ? [...a, k] : a.filter((x) => x !== k)))} /><span>{l}</span></label>)}</fieldset>}
      <Said error={error} />
      <button className="sd-btn" disabled={busy || reading}>{busy ? 'Saving' : 'Save the quote'}</button>
    </form>
  );
}
function Confirm({ words, item, q, done }: { words: QuoteWords; item: QuoteItem; q: Quote; done: () => void }) {
  const { busy, error, save } = useSave(words, done);
  return <div className="sd-stack"><p>{q.supplier}: <strong>{priceText(q)}</strong>{q.price_terms && !item.work ? ` (${termLabel(q.price_terms)})` : ''}. Check it against their message first.</p><Said error={error} />
    <button type="button" className="sd-btn" disabled={busy} onClick={() => void save({ what: 'confirm', id: q.id, unit_price: q.unit_price, currency: q.currency, price_terms: q.price_terms, moq: q.moq })}>The price is right</button></div>;
}
function Aside({ words, q, done }: { words: QuoteWords; q: Quote; done: () => void }) {
  const { busy, error, save } = useSave(words, done), [why, setWhy] = useState('');
  return <form className="sd-stack" onSubmit={(e) => { e.preventDefault(); void save({ what: 'aside', id: q.id, why }) }}><Field label="Why"><input required maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} /></Field><Said error={error} /><button className="sd-btn" disabled={busy}>Set it aside</button></form>;
}

// ---------------------------------------------------------------- the comparison
function Row({ words, item, q, suppliers }: { words: QuoteWords; item: QuoteItem; q: Quote; suppliers: QuoteSupplier[] }) {
  const [form, setForm] = useState<'' | 'edit' | 'confirm' | 'aside'>(''), edit = useRef<HTMLButtonElement>(null), close = () => { setForm(''); edit.current?.focus() };
  const link = q.link ?? q.supplier_url, total = item.work ? null : totalText(q, item.quantity), gap = (k: string) => <span className="sd-small">{gapText(q, k)}</span>;
  return (<>
    <tr data-testid="quote-row" data-best={q.best || undefined}>
      <td><strong>{q.supplier}</strong> <span className="sd-small">{kindOf(words, q.kind)}</span>{link && <> <a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Open the page of ${q.supplier}`}>Open</a></>}</td>
      <td data-label="Price">{q.unit_price === null ? gap('unit_price') : <><strong>{priceText(q)}</strong>{!item.work && <span className="sd-small"> {q.price_terms ? termLabel(q.price_terms) : gapText(q, 'price_terms')}</span>}{total && <span className="sq-line sd-small">{total}</span>}
        <span className="sq-line">{q.best && <span className="sd-state" data-state="signed">{bestText(q, item)}</span>} {!q.verified && <span className="sd-state" data-state="part">To confirm</span>} {q.ended && <span className="sd-state" data-state="expired">Price ended {day(q.valid_until!)}</span>}</span></>}</td>
      {!item.work && <td data-label="Smallest order">{q.moq?.toLocaleString('en-CA') ?? gap('moq')}</td>}
      <td data-label="How long">{q.lead_time ?? gap('lead_time')}</td>
      {!item.work && <td data-label="Shipping">{q.shipping ?? gap('shipping')}</td>}
      <td data-label="Pay by">{[q.card === 'yes' ? 'Card' : q.card === 'no' ? 'No card' : '', q.other_payment].filter(Boolean).join(', ') || <span className="sd-small">{q.card === 'no_answer' ? 'No answer yet' : 'Not asked'}</span>}</td>
      <td><div className="sd-row">
        {!q.verified && q.unit_price !== null && <button type="button" className="sd-btn sd-quiet" aria-expanded={form === 'confirm'} aria-label={`Confirm the price of ${q.supplier}`} onClick={() => setForm(form === 'confirm' ? '' : 'confirm')}>Confirm</button>}
        {q.file && <a href={`${words.api}?file=${q.id}`} target="_blank" rel="noopener" aria-label={`File of ${q.supplier}`}>File</a>}
        <button ref={edit} type="button" className="sd-link" aria-expanded={form === 'edit'} aria-label={`Edit the quote of ${q.supplier}`} onClick={() => setForm(form === 'edit' ? '' : 'edit')}>Edit</button>
        <button type="button" className="sd-link" aria-expanded={form === 'aside'} aria-label={`Set aside the quote of ${q.supplier}`} onClick={() => setForm(form === 'aside' ? '' : 'aside')}>Set aside</button></div></td>
    </tr>
    {(form || q.notes) && <tr className="sq-under"><td colSpan={item.work ? 5 : 7}>{q.notes && <p className="sd-note">{q.notes}</p>}
      {form === 'edit' && <QuoteForm words={words} item={item} quote={q} suppliers={suppliers} done={close} />}{form === 'confirm' && <Confirm words={words} item={item} q={q} done={close} />}{form === 'aside' && <Aside words={words} q={q} done={close} />}</td></tr>}
  </>);
}
function Item({ words, item, suppliers }: { words: QuoteWords; item: QuoteItem; suppliers: QuoteSupplier[] }) {
  const { busy, error, save } = useSave(words);
  return (
    <section className="sd-card" aria-label={item.title} data-testid="quote-item">
      <div className="sd-row"><h2>{item.title}</h2>{!item.work && item.quantity !== null && <span className="sd-small">{item.quantity.toLocaleString('en-CA')} wanted</span>}{item.needs_quote && <span className="sd-state" data-state="expired">No price yet</span>}{item.about && <a href={item.about.href}>{item.about.label}</a>}</div>
      {item.spec && <p className="sd-note sd-break">{item.spec}</p>}
      {item.quotes.length > 0 ? <div className="sd-tablebox"><table className="sd-table sq-table" aria-label={`Quotes for ${item.title}`}><thead><tr><th scope="col">Supplier</th><th scope="col">Price</th>{!item.work && <th scope="col">Smallest order</th>}<th scope="col">How long</th>{!item.work && <th scope="col">Shipping</th>}<th scope="col">Pay by</th><th scope="col"><span className="sq-hide">What to do</span></th></tr></thead>
        <tbody>{item.quotes.map((q) => <Row key={q.id} words={words} item={item} q={q} suppliers={suppliers} />)}</tbody></table></div> : <p className="sd-note">No quote yet.</p>}
      <Said error={error} />
      <div className="sd-row">
        {!item.closed && <Open label="Add a quote" testId="quote-add">{(close) => <QuoteForm words={words} item={item} quote={null} suppliers={suppliers} done={close} />}</Open>}
        <Open label="Edit" quiet>{(close) => <QuoteItemForm words={words} item={item} done={close} />}</Open>
        <button type="button" className="sd-link" disabled={busy} onClick={() => void save({ what: 'item', id: item.id, closed: !item.closed })}>{item.closed ? 'Open it again' : item.work ? 'Decided or dropped' : 'Bought or dropped'}</button>
      </div>
    </section>
  );
}

function SupplierForm({ words, s, done }: { words: QuoteWords; s?: QuoteSupplier; done: () => void }) {
  const { busy, error, save } = useSave(words, done), [rev] = useState(s?.rev);
  const send = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void save({ what: 'supplier', ...(s ? (s.id ? { id: s.id, rev } : { ref: s.ref }) : {}), ...Object.fromEntries(new FormData(e.currentTarget)), ...(s?.ref ? { kind: s.kind } : {}) }) };
  const f = (name: keyof QuoteSupplier, label: string, type = 'text', max = 300) => <Field label={label}><input name={name} type={type} maxLength={type === 'date' ? undefined : max} defaultValue={String(s?.[name] ?? '')} required={name === 'name'} /></Field>;
  return (
    <form className="sd-stack" onSubmit={send}><div className="sd-two">{f('name', 'Name', 'text', 160)}
      {!s?.ref && <Field label="Kind of supplier"><select name="kind" required defaultValue={s?.kind ?? ''}><option value="">Choose</option>{words.kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}<option value="other">Other</option></select></Field>}
      {f('contact_name', 'Contact', 'text', 160)}{f('contact_email', 'Email', 'email')}{f('contact_phone', 'Phone', 'tel', 60)}{f('url', 'Website', 'url', 1000)}
      <Field label="Takes a card"><select name="card" defaultValue={s?.card ?? 'not_asked'}>{ANSWERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>{f('other_payment', 'Other ways to pay')}{f('next_action', 'Next step')}{f('next_action_on', 'On', 'date')}</div>
      <Field label="Notes"><textarea name="notes" rows={2} maxLength={2000} defaultValue={s?.notes ?? ''} /></Field><Said error={error} /><button className="sd-btn" disabled={busy}>{busy ? 'Saving' : 'Save'}</button></form>
  );
}
function Suppliers({ words, rows }: { words: QuoteWords; rows: QuoteSupplier[] }) {
  return (<div className="sd-stack">
    <Open label="Add a supplier" testId="supplier-add">{(close) => <SupplierForm words={words} done={close} />}</Open>
    {rows.length ? <ul className="sd-card sd-list" aria-label="Suppliers">{rows.map((s) => (<li key={supplierKey(s)}>
      <span><strong>{s.name}</strong> <span className="sd-small">{kindOf(words, s.kind)}, {s.quotes} quote{s.quotes === 1 ? '' : 's'}</span></span>
      <span className="sd-note sd-break">{[s.contact_name, s.contact_email, s.contact_phone].filter(Boolean).join(', ') || 'No contact yet'}{s.next_action ? `. Next: ${s.next_action}${s.next_action_on ? `, ${day(s.next_action_on)}` : ''}` : ''}</span>
      <Open label={<>Edit<span className="sq-hide"> {s.name}</span></>} quiet>{(close) => <SupplierForm words={words} s={s} done={close} />}</Open></li>))}</ul> : <p className="sd-card sd-note">No supplier yet.</p>}
  </div>);
}

/** The whole page: what we asked for, side by side; what was offered unasked; what is closed; the suppliers. */
export function SupplierQuotes({ board, words, start }: { board: QuoteBoard; words: QuoteWords; start?: QuoteStart }) {
  const [tab, setTab] = useState<'compare' | 'suppliers'>('compare'), [adding, setAdding] = useState(!!start), { box, back } = useFocus(adding);
  const open = board.items.filter((i) => !i.closed), asked = open.filter((i) => i.requested), offered = open.filter((i) => !i.requested), closed = board.items.filter((i) => i.closed);
  const list = (rows: QuoteItem[]) => rows.map((i) => <Item key={i.id} words={words} item={i} suppliers={board.suppliers} />);
  return (
    <div className="sd sd-stack" data-testid="supplier-quotes">
      <div className="sd-tabs" role="group" aria-label="Show"><button type="button" aria-pressed={tab === 'compare'} onClick={() => setTab('compare')}>Compare</button><button type="button" aria-pressed={tab === 'suppliers'} onClick={() => setTab('suppliers')}>Suppliers ({board.suppliers.length})</button></div>
      {tab === 'suppliers' ? <Suppliers words={words} rows={board.suppliers} /> : <>
        {adding ? <div ref={box}><section className="sd-card sd-now" aria-label="What we want prices for"><h2>What we want prices for</h2><QuoteItemForm words={words} start={start} done={() => setAdding(false)} /><button type="button" className="sd-link" onClick={() => setAdding(false)}>Close</button></section></div>
          : <button ref={back} type="button" className="sd-btn" onClick={() => setAdding(true)} data-testid="item-add">Compare prices for something new</button>}
        {list(asked)}{!asked.length && !adding && <p className="sd-card sd-note">Nothing to compare yet. Add what you want prices for, then each supplier&apos;s quote.</p>}
        {offered.length > 0 && <><h2>Offered to us, not asked for</h2>{list(offered)}</>}
        {closed.length > 0 && <details className="sd-more"><summary>{words.buys === 'products' ? 'Bought' : 'Decided'} or dropped ({closed.length})</summary><div className="sd-stack">{list(closed)}</div></details>}
      </>}
    </div>
  );
}
