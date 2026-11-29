import { NextResponse } from 'next/server';
import { call } from '@/server/db';
import { currentStaff } from '@/server/session';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { readBugReport } from '@kit/bug-report/server.ts';

// Report a bug (0019; kit bug-report): POST the form a BugReportButton sends (checked and cleaned again here), the
// pictures kept in the site's database (it has no file store). GET ?id=<report>&n=<i>: one picture, for its reporter or
// an Admin (the database decides). Never cached.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const words = (e: unknown, d: string) => (e instanceof Error ? e.message.replace(/^.*?ERROR:\s*/, '') : d);

export async function POST(req: Request) {
  const st = await currentStaff();
  if (!st) return NextResponse.json({ ok: false, message: 'Sign in again.' }, { status: 401, headers: H });
  const s = { staff_id: st.session.staff_id };
  const host = req.headers.get('host') ?? 'almash.ca';
  if (req.headers.get('sec-fetch-site') && req.headers.get('sec-fetch-site') !== 'same-origin') return NextResponse.json({ ok: false, message: 'Not permitted.' }, { status: 403, headers: H });
  const r = await readBugReport(await req.formData().catch(() => null), { origin: `https://${host}`, portals: ['staff'], schema: SCHEMA_MARKER, userAgent: req.headers.get('user-agent') });
  if (!r.ok) return NextResponse.json({ ok: false, message: r.message }, { status: r.status, headers: H });
  try {
    const out = await call<{ id: string; number: string }>('bug_report_create', s.staff_id, { ...r.report, portal: 'staff' });
    for (const [i, shot] of r.shots.entries()) await call('bug_report_shot_add', s.staff_id, out.id, i, shot.mime, Buffer.from(shot.bytes));
    return NextResponse.json({ ok: true, data: out }, { headers: H });
  } catch (e) {
    return NextResponse.json({ ok: false, message: words(e, 'The report was not sent.') }, { status: 400, headers: H });
  }
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = q.get('id') ?? '', n = Number(q.get('n') ?? 0);
  if (!UUID.test(id) || !Number.isInteger(n) || n < 0 || n > 5) return new NextResponse('Unknown picture.', { status: 400 });
  const st = await currentStaff();
  if (!st) return new NextResponse('Sign in again.', { status: 401 });
  const s = { staff_id: st.session.staff_id };
  const row = await call<{ mime: string; b64: string } | null>('bug_report_shot_get', s.staff_id, id, n).catch(() => null);
  if (!row?.b64) return new NextResponse('No such picture.', { status: 404 });
  return new NextResponse(new Uint8Array(Buffer.from(row.b64, 'base64')), { headers: { 'content-type': row.mime, ...H, 'x-content-type-options': 'nosniff' } });
}
