import { NextResponse } from 'next/server';
import { call, dbMessage } from '@/lib/db/repo';
import { getSession } from '@/lib/server/session';
import { earningsRange, earningsSheet, type CsvRow } from '@/lib/ui/earnings';

// The owner's earnings as a spreadsheet file (0035, REQ-116): net per day, business and currency for the range on the
// Earnings page. Money totals only: this is the one download the hub has (rules.test.ts holds that).
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return new NextResponse('Sign in again.', { status: 401 });
  if (!s.is_owner) return new NextResponse('Only the owner can download this.', { status: 403 });
  const q = new URL(req.url).searchParams;
  const r = earningsRange({ range: 'custom', from: q.get('from') ?? undefined, to: q.get('to') ?? undefined }, new Date());
  const biz = /^[a-z]{3,12}$/.test(q.get('business') ?? '') ? q.get('business') : null;
  try {
    const e = await call<{ rows: CsvRow[] }>('portal_earnings', s.staff_id, r.from, r.to, biz);
    return new NextResponse(`\uFEFF${earningsSheet(e.rows)}`, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="earnings-${r.from}-to-${r.to}.csv"`, 'cache-control': 'private, no-store' } });
  } catch (x) { return new NextResponse(dbMessage(x), { status: 400 }); }
}
