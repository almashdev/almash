// Data checks (REQ-029): the shapes app.data_issues_of returns (sql/data-checks.sql.tmpl) and small helpers the pop-up,
// the Admin list and the reminder email share. The checks themselves live in the business's database.
export type DataCheckSeverity = 'blocking' | 'warning';
export interface DataIssue { key: string; severity: DataCheckSeverity | string; label: string; message: string; fix: string; fingerprint?: string }

/** True when one of the issues cannot be put off. */
export const hasBlocking = (issues: readonly DataIssue[]): boolean => issues.some((i) => i.severity === 'blocking');

/** "1 detail" or "3 details": the count in plain words. */
export const detailCount = (n: number): string => `${n} ${n === 1 ? 'detail' : 'details'}`;

/** Reads the issues from a door answer, keeping only well formed rows (a missing field never breaks a page). */
export function readIssues(v: unknown): DataIssue[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is DataIssue => !!x && typeof x === 'object' && typeof (x as DataIssue).key === 'string' && typeof (x as DataIssue).message === 'string')
    .map((x) => ({ key: x.key, severity: x.severity === 'blocking' ? 'blocking' : 'warning', label: String(x.label ?? ''), message: x.message, fix: String(x.fix ?? ''), fingerprint: x.fingerprint }));
}

/** The plain text list for a reminder email: one line per issue, the message then the fix. */
export const issueLines = (issues: readonly DataIssue[]): string => issues.map((i) => `${i.message} ${i.fix}`.trim()).join('\n');
