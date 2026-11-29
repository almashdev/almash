import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Badge, Filters, PageHead, Table, when, type Col } from '@/components/ui';

export const metadata = { title: 'Bug reports' };
type Row = { id: string; number: string; status: string; severity: string; page_path: string; happened: string; created_at: string; reporter: { name: string } | null; screenshot_count: number };
const SEV: Record<string, [string, string]> = { blocks_work: ['urgent', 'Blocks work'], annoying: ['warn', 'Annoying'], cosmetic: ['info', 'Cosmetic'] };
const STATUS: Record<string, string> = { new: 'New', triaged: 'Triaged', fixed: 'Fixed', wont_fix: "Won't fix" };

// Report a bug (0016): the owner and business Admins see every hub report; anyone else their own. Newest first.
// The businesses' own reports are in the Inbox (kind Bug report), with a link to each business's page.
export default async function BugReports({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/bug-reports');
  const status = ['open', 'new', 'triaged', 'fixed', 'wont_fix'].includes(sp.status ?? '') ? sp.status! : 'open';
  const r = await call<{ reports: Row[]; counts: Record<string, number> }>('bug_reports_read', s.staff_id, { status });
  const cols: Array<Col<Row>> = [
    { key: 'number', label: 'Report', render: (b) => <Link href={`/bug-reports/${b.id}`}>{b.number}</Link> },
    { key: 'severity', label: 'How bad', render: (b) => <Badge s={SEV[b.severity]?.[0] ?? 'info'}>{SEV[b.severity]?.[1] ?? b.severity}</Badge> },
    { key: 'happened', label: 'What happened', render: (b) => <>{b.happened}<div className="small muted">{b.page_path}</div></> },
    { key: 'reporter', label: 'From', render: (b) => b.reporter?.name ?? '' },
    { key: 'status', label: 'Status', render: (b) => STATUS[b.status] ?? b.status },
    { key: 'created_at', label: 'Sent', render: (b) => when(b.created_at) }
  ];
  return (
    <>
      <PageHead title="Bug reports" purpose="What staff reported with the Report a bug button: the page, the browser and its last errors, and pictures." />
      <Filters base="/bug-reports" name="status" value={status} options={[['open', `Open (${(r.counts.new ?? 0) + (r.counts.triaged ?? 0)})`], ['new', 'New'], ['triaged', 'Triaged'], ['fixed', 'Fixed'], ['wont_fix', "Won't fix"]]} sp={sp} />
      <Table cols={cols} rows={r.reports} rowKey={(b) => b.id} empty="No bug reports here." testId="bug-reports" sort={false} />
    </>
  );
}
