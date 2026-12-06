const minutes = (t, offset) => Math.floor(t / 60_000) + offset;
export function due(job, now, offsetMinutes = 0) {
    const local = new Date(now + offsetMinutes * 60_000);
    if (job.weekdays && !job.weekdays.includes(local.getUTCDay()))
        return false;
    if (job.dailyAt) {
        const [h, m] = job.dailyAt.split(':').map(Number);
        return local.getUTCHours() === h && local.getUTCMinutes() === (m ?? 0);
    }
    const n = job.every ?? 1;
    return minutes(now, 0) % n === 0;
}
/** Runs the due jobs one after another; one failing never stops the next. Errors are named, not detailed (no secrets in logs). */
export async function tick(jobs, now = new Date(), offsetMinutes = 0) {
    const out = [];
    for (const j of jobs.filter((x) => due(x, now.getTime(), offsetMinutes))) {
        const t0 = Date.now();
        try {
            await j.run(now);
            out.push({ name: j.name, ok: true, ms: Date.now() - t0 });
        }
        catch (e) {
            out.push({ name: j.name, ok: false, error: e instanceof Error ? e.name : 'error', ms: Date.now() - t0 });
        }
    }
    return out;
}
