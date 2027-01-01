import { MAX_SHOTS, MAX_SHOT_BYTES, MIN_HAPPENED, SEVERITIES, cleanContext, cleanLogs, imageKind, pagePath, redact } from "./logs.js";
/** Reads the multipart form (report = JSON, shot = up to six images). `portals` are the portal names this business has. */
export async function readBugReport(form, o) {
    let r;
    try {
        r = JSON.parse(String(form?.get('report') ?? ''));
    }
    catch {
        return { ok: false, status: 400, message: 'The report is missing.' };
    }
    const happened = typeof r.happened === 'string' ? r.happened.trim() : '';
    if (happened.length < MIN_HAPPENED)
        return { ok: false, status: 400, message: `Describe what happened in at least ${MIN_HAPPENED} characters.` };
    const sev = SEVERITIES.find(([k]) => k === r.severity)?.[0];
    if (!sev)
        return { ok: false, status: 400, message: 'Choose how bad it is.' };
    const files = (form?.getAll('shot') ?? []).filter((f) => typeof f === 'object' && f !== null && 'arrayBuffer' in f && f.size > 0);
    if (files.length > MAX_SHOTS)
        return { ok: false, status: 400, message: `At most ${MAX_SHOTS} pictures.` };
    if (files.some((f) => f.size > MAX_SHOT_BYTES))
        return { ok: false, status: 413, message: 'Each picture must be under 5 MB.' };
    const shots = [];
    for (const [i, f] of files.entries()) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const k = imageKind(bytes);
        if (!k)
            return { ok: false, status: 400, message: 'Pictures must be PNG, JPEG or WebP images.' };
        shots.push({ bytes, ext: k.ext, mime: k.mime, kind: i === 0 && r.auto_shot === true ? 'auto' : 'upload' });
    }
    const portal = o.portals.includes(String(r.portal)) ? String(r.portal) : (o.portals[0] ?? 'staff');
    const context = { ...cleanContext(r.context), ...(o.schema ? { schema: o.schema } : {}), build: o.build ?? o.schema ?? '', user_agent: redact(o.userAgent ?? '', 300), reported_at: new Date().toISOString() };
    return { ok: true, shots, report: {
            id: crypto.randomUUID(), happened: happened.slice(0, 4000), expected: typeof r.expected === 'string' && r.expected.trim() ? r.expected.slice(0, 2000) : null,
            steps: typeof r.steps === 'string' && r.steps.trim() ? r.steps.slice(0, 4000) : null, severity: sev, portal, page_path: pagePath(String(r.page ?? '/'), o.origin), context, client_logs: cleanLogs(r.logs, o.origin)
        } };
}
/** The storage key of a report's picture (built by the server, never from the browser). */
export const bugShotKey = (reportId, ext) => `bug-reports/${reportId}/${crypto.randomUUID()}.${ext}`;
export const BUG_STATUSES = ['new', 'triaged', 'fixed', 'wont_fix'];
export const BUG_STATUS_LABEL = { new: 'New', triaged: 'Triaged', fixed: 'Fixed', wont_fix: "Won't fix" };
export const BUG_SEVERITY_LABEL = Object.fromEntries(SEVERITIES);
