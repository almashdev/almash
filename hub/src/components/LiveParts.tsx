import type { LivePart } from '@/lib/server/live';
import { ago } from './ui';

/** Which businesses answered a live read; the ones that did not are named, the page still shows the rest. */
export function LiveStatus({ parts }: { parts: Array<LivePart<unknown>> }) {
  const bad = parts.filter((p) => !p.ok), more = parts.filter((p) => p.more);
  if (!bad.length && !more.length) return null;
  return (
    <div className="h-live small muted" role="status">
      {bad.map((p) => <p key={p.business}><b>{p.name}</b>: {p.message} {p.old && p.as_of ? <span className="h-chip h-chip--amber">Showing what it had {ago(p.as_of)} ago</span> : null}</p>)}
      {more.length > 0 && <p>Only the newest 200 of {more.map((p) => p.name).join(', ')} are here. The rest is in the business&apos;s own portal.</p>}
    </div>
  );
}
