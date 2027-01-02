import { call, json } from '../db/repo.ts';
import { callBusiness, type BizResult } from './bizclient.ts';

// Every person who waits for an answer, in one list (0047, REQ-001). Once a minute each open business is asked for its new
// leads, its new requests and its open To dos; the chats and messages come from the To dos (app.waiting_tick), which also
// writes the owner's email. A part that did not answer, or not to its end, changes nothing: nobody leaves the list by a fault.
type Get = (business: string, path: string) => Promise<BizResult>;
type Row = Record<string, unknown>;
/** `from`: the oldest moment the reading reached, null when it read the whole list. A part that was not read is null. */
export interface Part { rows: Row[]; from: string | null }
export interface Waiting { leads: Part | null; requests: Part | null; todos: { ids: Record<string, string>; rows: Row[]; whole: boolean } | null }

const PAGES = 10;
/** A list, newest first, page by page: null when its first page did not come, `whole` false when it broke off or goes on past 2,000 rows. */
async function all(get: Get, business: string, path: string): Promise<{ rows: Row[]; whole: boolean } | null> {
  const rows: Row[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < PAGES; i++) {
    const r: BizResult = await get(business, `${path}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    if (i === 0 && !r.ok && r.status === 404 && r.code === 'not_supported') return { rows, whole: true };   // a business without that list
    if (!r.ok || !Array.isArray(r.data)) return i === 0 ? null : { rows, whole: false };
    rows.push(...(r.data as unknown[]).filter((x): x is Row => !!x && typeof x === 'object' && typeof (x as Row).id === 'string'));
    if (!r.next_cursor) return { rows, whole: true };
    cursor = r.next_cursor;
  }
  return { rows, whole: false };
}

/** The rows of a list that wait for us, with how far back the reading reached. */
function part(got: { rows: Row[]; whole: boolean } | null, at: string, name: string, waits: (r: Row) => boolean): Part | null {
  if (!got) return null;
  return {
    from: got.whole ? null : String(got.rows.at(-1)?.[at] ?? new Date().toISOString()),
    rows: got.rows.filter(waits).map((r) => ({ id: r.id, name: r[name], at: r[at], url: r.url, source: r.source, kind: r.kind, number: r.number, message: r.message, starts_at: r.starts_at, ends_at: r.ends_at, next_step: r.next_step, assignee: r.assignee_staff_id }))
  };
}

/** A request waits while it is new; one that was given a price waits for the customer. A shop order that is new is a checkout
 *  nobody paid: it waits for us once it is paid. */
const requestWaits = (r: Row) => (r.kind === 'order' && (r.status === 'new' || r.status === 'paid') ? r.status === 'paid' : r.status_group === 'new' && r.status !== 'quoted');

/** The open To dos of a business, by id: what it no longer lists is closed there. `rows`: their words as they are now (0063), since
 *  an edited To do is not always in the business's changes. Null when it did not answer. */
export async function readTodos(get: Get, business: string): Promise<Waiting['todos']> {
  const got = await all(get, business, '/todos?status=open&limit=200');
  return got && { ids: Object.fromEntries(got.rows.map((r) => [r.id, String(r.status)])), rows: got.rows.map((r) => ({ id: r.id, title: r.title, detail: r.detail, role: r.role, url: r.url })), whole: got.whole };
}

/** What one business says. */
export async function readBusiness(get: Get, business: string): Promise<Waiting> {
  const [leads, orders, todos] = await Promise.all([all(get, business, '/leads?status=new&limit=200'), all(get, business, '/orders?limit=200'), readTodos(get, business)]);
  return {
    leads: part(leads, 'created_at', 'name', (r) => r.status === 'new'),
    requests: part(orders, 'placed_at', 'customer_name', requestWaits),
    todos
  };
}

/** The minute step: every open business is read, then the list is brought up to date and the email written. */
export async function readWaiting(): Promise<void> {
  const from = new Date().toISOString();
  await Promise.all((await call<string[]>('waiting_businesses')).map(async (b) => {
    const w = await readBusiness((x, p) => callBusiness(x, 'GET', p), b);
    await call('waiting_save', b, json(w.leads), json(w.requests), json(w.todos), from);
  }));
  await call('waiting_tick');
  // a business that is not open yet has nobody waiting, but a To do closed there is closed here too (0053). Last, and a
  // failure is only logged: it never holds up the people who wait
  await Promise.all((await call<string[]>('todo_businesses')).map(async (b) => {
    const todos = await readTodos((x, p) => callBusiness(x, 'GET', p), b);
    if (todos) await call('waiting_save', b, json(null), json(null), json(todos), from);
  })).catch((e: unknown) => console.error('closed To dos of a business in setup', e instanceof Error ? e.message : e));
}
