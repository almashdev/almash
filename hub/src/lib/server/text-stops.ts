import 'server-only';
import { call } from '../db/repo.ts';
import { callBusiness } from './bizclient.ts';

// A text STOP also stops marketing email of every business on the shared line (REQ-132, 0042). The database says which business is
// due; each takes the whole list. The log names the business and never a number.
export async function pushTextStops(): Promise<void> {
  const due = await call<{ numbers: string[]; hash: string; businesses: string[] }>('text_stops_due');
  await Promise.all(due.businesses.map(async (b) => {
    const r = await callBusiness(b, 'POST', '/comms/stops', { body: { numbers: due.numbers }, timeoutMs: 10_000 });
    await call('text_stops_done', b, due.hash, r.ok ? null : `${r.code}: ${r.message}`);
  }));
}
