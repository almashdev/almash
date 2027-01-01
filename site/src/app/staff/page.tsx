import Link from 'next/link';
import { LiveRefresh } from '@/components/LiveRefresh';
import { when } from '@/lib/when';
import { door, requireStaff } from '@/server/session';

interface Todo { id: string; title: string; priority: number; created_at: string; lead_id: string | null; chat_id: string | null }
interface Act { id: number; at: string; summary: string; url: string | null }
interface Alert { code: string; severity: string; title: string; detail: string | null; url: string | null }

export default async function Today() {
  const s = await requireStaff('/staff');
  // each section has its own fallback: one read that fails (the database busy) leaves the others on the page (CarmaCars r46)
  const none = () => null;
  const [todosR, activityR, alertsR, enqR] = await Promise.all([
    door<Todo[]>(s, 'staff_read', 'todos').catch(none), door<Act[]>(s, 'staff_read', 'activity').catch(none), door<Alert[]>(s, 'staff_read', 'alerts').catch(none),
    door<{ counts: Record<string, number> }>(s, 'staff_read', 'enquiries', {}).catch(none)]);
  const todos = todosR ?? [], activity = activityR ?? [], alerts = alertsR ?? [], enq = enqR ?? { counts: {} as Record<string, number> };
  const missed = [enqR ? '' : 'the enquiry counts', todosR ? '' : 'your to-dos', alertsR ? '' : 'the alerts', activityR ? '' : 'the latest activity'].filter(Boolean);
  return (
    <>
      <LiveRefresh />
      <h1 className="h-2">Today</h1>
      {missed.length ? <p className="msg" role="status">Not loaded this time: {missed.join(', ')}. The page tries again in a moment.</p> : null}
      <div className="tiles">
        <Link className="tile" href="/staff/enquiries?status=new"><b>{enq.counts.new ?? 0}</b>New enquiries</Link>
        <Link className="tile" href="/staff/enquiries?status=contacted"><b>{enq.counts.contacted ?? 0}</b>In conversation</Link>
        <div className="tile"><b>{todos.length}</b>Open to-dos</div>
        <Link className="tile" href="/staff/health"><b>{alerts.length}</b>Open alerts</Link>
      </div>
      {alerts.map((a) => <p key={a.code} className="msg"><strong>{a.title}.</strong> {a.detail ? `${a.detail}${/[.!?]$/.test(a.detail) ? '' : '.'} ` : ''}{a.url ? <Link href={a.url}>Open</Link> : null}</p>)}
      <section className="panel">
        <h2>To do</h2>
        {todos.length ? <ul>{todos.map((t) => <li key={t.id}>{t.lead_id || t.chat_id ? <Link href={t.lead_id ? `/staff/enquiries/${t.lead_id}` : `/staff/chat?c=${t.chat_id}`}>{t.title}</Link> : t.title} <span className="note">{when(t.created_at)}</span></li>)}</ul> : <p className="note">Nothing waiting. New enquiries appear here.</p>}
      </section>
      <section className="panel">
        <h2>Latest activity</h2>
        {activity.length ? <ul>{activity.slice(0, 20).map((a) => <li key={a.id}>{a.url ? <Link href={a.url}>{a.summary}</Link> : a.summary} <span className="note">{when(a.at)}</span></li>)}</ul> : <p className="note">No activity yet.</p>}
      </section>
    </>
  );
}
