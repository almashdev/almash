import { callOffStaffMessages, sendStaffMessage, staffMessageFates } from "../comms/hub-staff.js";
export async function runReach(rpc, hub, fetcher = fetch) {
    const due = await rpc('reach_due');
    let sent = 0;
    for (const m of due) {
        const r = hub?.base && hub.keyId && hub.secret ? await sendStaffMessage(hub, m, fetcher) : { ok: false, error: 'The hub connection is missing.', final: true };
        if (r.ok)
            sent++;
        else
            console.warn(`reach ${m.id}: ${r.error}`);
        await rpc('reach_done', { p: { id: m.id, ...r } });
    }
    if (hub?.base) {
        const ids = await rpc('reach_called_off');
        if (ids?.length)
            await callOffStaffMessages(hub, ids, fetcher);
    }
    // what became of those the hub took before: one that never arrived goes by email. A hub that does not answer is asked again, and not for ever
    const open = await rpc('reach_waiting');
    if (open?.length)
        await rpc('reach_settle', { p: hub?.base ? await staffMessageFates(hub, open, fetcher) ?? [] : [] });
    return { sent, failed: due.length - sent };
}
