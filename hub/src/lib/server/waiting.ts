import { call, json } from '../db/repo.ts';
import { callBusiness, type BizResult } from './bizclient.ts';

// Every person who waits for an answer, in one list (0047, REQ-001). Once a minute each open business is asked for its new
// leads, its new requests and its open To dos; the chats and messages come from the To dos (app.waiting_tick), which also
// writes the owner's email. A part that did not answer, or not to its end, changes nothing: nobody leaves the list by a fault.
type Get = (business: string, path: string) => Promise<BizResult>;
type Row = Record<string, unknown>;
export interface Waiting { leads: Row[] | null; requests: Row[] | null; todos: string[] | null; tooLong: string[] }

const PAGES = 10;
/** A whole list, page by page; null when it could not be read to its end. A business without that list has an empty one. */
async function all(get: Get, business: string, path: string): Promise<{ rows: Row[] | null; tooLong?: true }> {
  const rows: Row[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < PAGES; i++) {
    const r: BizResult = await get(business, `${path}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    if (!r.ok) return { rows: i === 0 && r.status === 404 && r.code === 'not_supported' ? [] : null };
    if (!Array.isArray(r.data)) return { rows: null };
    rows.push(...(r.data as unknown[]).filter((x): x is Row => !!x && typeof x === 'object' && typeof (x as Row).id === 'string'));
    if (!r.next_cursor) return { rows };
    cursor = r.next_cursor;
  }
  return { rows: null, tooLong: true };
}

const pick = (r: Row, name: unknown, at: unknown): Row => ({ id: r.id, name, at, url: r.url, source: r.source, kind: r.kind, number: r.number, next_step: r.next_step });

/** What one business says. A request counts while it is new; one that was already given a price waits for the customer. */
export async function readBusiness(get: Get, business: string): Promise<Waiting> {
  const [leads, orders, todos] = await Promise.all([all(get, business, '/leads?status=new&limit=200'), all(get, business, '/orders?limit=200'), all(get, business, '/todos?status=open&limit=200')]);
  return {
    leads: leads.rows?.filter((r) => r.status === 'new').map((r) => pick(r, r.name, r.created_at)) ?? null,
    requests: orders.rows?.filter((r) => r.status_group === 'new' && r.status !== 'quoted').map((r) => pick(r, r.customer_name, r.placed_at)) ?? null,
    todos: todos.rows?.map((r) => String(r.id)) ?? null,
    tooLong: [['leads', leads], ['requests', orders], ['To dos', todos]].filter(([, x]) => (x as { tooLong?: true }).tooLong).map(([n]) => n as string)
  };
}

/** The minute step. A list too long to read is an error the job watch shows, after everybody else was read and told. */
export async function readWaiting(): Promise<void> {
  const from = new Date().toISOString();
  const bad: string[] = [];
  await Promise.all((await call<string[]>('waiting_businesses')).map(async (b) => {
    const w = await readBusiness((x, p) => callBusiness(x, 'GET', p), b);
    if (w.tooLong.length) bad.push(`${b}: ${w.tooLong.join(', ')}`);
    await call('waiting_save', b, json(w.leads), json(w.requests), json(w.todos), from);
  }));
  await call('waiting_tick');
  if (bad.length) throw new Error(`More than ${PAGES * 200} rows, not read to the end: ${bad.join('; ')}`);
}
