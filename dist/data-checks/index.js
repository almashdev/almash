/** True when one of the issues cannot be put off. */
export const hasBlocking = (issues) => issues.some((i) => i.severity === 'blocking');
/** "1 detail" or "3 details": the count in plain words. */
export const detailCount = (n) => `${n} ${n === 1 ? 'detail' : 'details'}`;
/** Reads the issues from a door answer, keeping only well formed rows (a missing field never breaks a page). */
export function readIssues(v) {
    if (!Array.isArray(v))
        return [];
    return v.filter((x) => !!x && typeof x === 'object' && typeof x.key === 'string' && typeof x.message === 'string')
        .map((x) => ({ key: x.key, severity: x.severity === 'blocking' ? 'blocking' : 'warning', label: String(x.label ?? ''), message: x.message, fix: String(x.fix ?? ''), fingerprint: x.fingerprint }));
}
/** The plain text list for a reminder email: one line per issue, the message then the fix. */
export const issueLines = (issues) => issues.map((i) => `${i.message} ${i.fix}`.trim()).join('\n');
