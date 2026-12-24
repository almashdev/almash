// The sync worker (D6, 6.6): every 30 seconds, per business in parallel, the streams app.sync_plan() says are due.
// Each call has the 3-second limit of the business client; a failure is recorded (three in a row: back off to every
// 2 minutes and raise a hub alert, in SQL) and never stops the other businesses. Pure: the database and the business
// client come in as functions, so the unit test runs it with fakes.

export type Stream = 'changes' | 'money' | 'meta' | 'customers';
export interface PlanItem { business: string; streams: Stream[]; cursor: string | null; customers_cursor: string | null; money_cursor?: string | null }
export type Got = { ok: true; data: unknown; next_cursor: string | null } | { ok: false; code: string; message: string };

export interface SyncDeps {
  plan: () => Promise<PlanItem[]>;
  get: (business: string, pathAndQuery: string) => Promise<Got>;
  apply: {
    changes: (business: string, data: unknown, cursor: string | null) => Promise<unknown>;
    money: (business: string, rows: unknown, cursor: string | null) => Promise<unknown>;
    meta: (business: string, meta: unknown) => Promise<unknown>;
    customers: (business: string, rows: unknown, cursor: string | null) => Promise<unknown>;
  };
  failed: (business: string, stream: Stream, error: string) => Promise<unknown>;
  /** today in the businesses' time zone, YYYY-MM-DD */
  today: () => string;
}

export interface SyncSummary { business: string; ok: Stream[]; failed: Stream[] }

const q = (o: Record<string, string | null | undefined>) => {
  const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '') as Array<[string, string]>).toString();
  return s ? `?${s}` : '';
};
export const minusDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

// Earnings: every 10 minutes the last days (a payment can still change), and once a day the whole range the pages offer.
const RECENT = 3, FULL = 398;
export function pathFor(stream: Stream, item: PlanItem, today: string, full = false): string {
  switch (stream) {
    case 'changes': return `/changes${q({ cursor: item.cursor })}`;
    case 'money': return `/money/days${q({ from: minusDays(today, full ? FULL : RECENT), to: today })}`;
    case 'meta': return '/meta';
    case 'customers': return `/customers/changes${q({ cursor: item.customers_cursor, limit: '200' })}`;
  }
}

async function one(d: SyncDeps, item: PlanItem, today: string): Promise<SyncSummary> {
  const out: SyncSummary = { business: item.business, ok: [], failed: [] };
  for (const stream of item.streams) {
    try {
      let full = stream === 'money' && item.money_cursor !== today;
      let r = await d.get(item.business, pathFor(stream, item, today, full));
      // a year may be too much for a busy business: the last days still arrive, the year is asked for again next time
      if (!r.ok && full) { full = false; r = await d.get(item.business, pathFor(stream, item, today)); }
      if (!r.ok) { await d.failed(item.business, stream, `${r.code}: ${r.message}`); out.failed.push(stream); continue; }
      if (stream === 'changes') await d.apply.changes(item.business, r.data, r.next_cursor);
      else if (stream === 'money') await d.apply.money(item.business, r.data, full ? today : null);
      else if (stream === 'meta') await d.apply.meta(item.business, r.data);
      else await d.apply.customers(item.business, r.data, r.next_cursor);
      out.ok.push(stream);
    } catch (e) {
      await d.failed(item.business, stream, `apply: ${(e as Error)?.message ?? 'error'}`.slice(0, 300)).catch(() => undefined);
      out.failed.push(stream);
    }
  }
  return out;
}

export async function syncOnce(d: SyncDeps): Promise<SyncSummary[]> {
  const plan = await d.plan();
  const today = d.today();
  const res = await Promise.allSettled(plan.map((p) => one(d, p, today)));
  return res.map((r, i) => (r.status === 'fulfilled' ? r.value : { business: plan[i]!.business, ok: [], failed: plan[i]!.streams }));
}
