import type { LivePart } from '@/lib/server/live';
import { Freshness } from './ui';

/** Which businesses answered a live read; the ones that did not are named, the page still shows the rest. */
export function LiveStatus({ parts }: { parts: Array<LivePart<unknown>> }) {
  const bad = parts.filter((p) => !p.ok);
  if (!bad.length) return null;
  return <p className="small muted" role="status">{bad.map((p) => `${p.name}: ${p.message}`).join(' ')} <Freshness syncedAt={null} notUpdating never /></p>;
}
