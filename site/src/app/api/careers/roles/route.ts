import { roleCountries, WORK_MODE } from '@/features/careers/roles';
import { careers } from '@/server/careers';
import { env } from '@/server/env';

// The careers feed every Almash business site reads (contract fixed 2026-11-13):
//   GET /api/careers/roles?business=<slug>  ->  { roles: [{ id, title, business, type, location, summary, apply_url }], updated_at }
// No business: every open role, PiggyBank's own feed included. apply_url is the central application on almash.ca. Public, cacheable for 10 minutes,
// readable from any origin. No pay and no applicant data ever appear here.
export const dynamic = 'force-dynamic';
const HEAD = { 'cache-control': 'public, max-age=600, stale-while-revalidate=3600', 'access-control-allow-origin': '*' };
export async function GET(req: Request) {
  const business = new URL(req.url).searchParams.get('business');
  if (business !== null && !/^[a-z][a-z0-9-]{1,39}$/.test(business)) return Response.json({ error: 'That business is not known.' }, { status: 400, headers: HEAD });
  const c = await careers();
  const origin = env.origin();
  const roles = c.roles.filter((r) => !business || r.business === business).map((r) => {
    const places = roleCountries(r).map((k) => k.name);
    return { id: r.slug, title: r.title, business: r.business, type: r.employment ?? WORK_MODE[r.work_mode], location: [WORK_MODE[r.work_mode], places.join(', ')].filter(Boolean).join(': '),
      summary: r.summary, apply_url: `${origin}/careers/${r.slug}/apply` };
  });
  const outside = (c.outside ?? []).filter((r) => !business || r.business === business)
    .map((r) => ({ id: r.id, title: r.title, business: r.business, type: r.type, location: r.location, summary: r.summary, apply_url: r.apply_url }));
  return Response.json({ roles: [...roles, ...outside], updated_at: c.as_of ?? new Date(0).toISOString() }, { headers: HEAD });
}
