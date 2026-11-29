import { call } from '@/lib/db/repo';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// 5.2: results of backups and restore tests, from the server's jobs (key id hub-jobs) or a business's own key.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  const b = r.body as { job?: string; business?: string | null; started_at?: string; finished_at?: string | null; ok?: boolean; note?: string };
  if (typeof b.job !== 'string' || !/^[a-z][a-z0-9-]{1,40}$/.test(b.job) || typeof b.started_at !== 'string') return problem(422, 'bad_job', 'job and started_at are required.');
  const business = r.keyId === 'hub-jobs' ? (b.business ?? null) : r.business;
  if (r.keyId !== 'hub-jobs' && b.business && b.business !== r.business) return problem(403, 'wrong_business', 'A business reports only its own jobs.');
  const id = await call('job_run_record', b.job, business, b.started_at, b.finished_at ?? null, b.ok ?? null, b.note ?? null);
  return envelope({ id: String(id) });
}
