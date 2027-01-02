const said = (e, own) => (own ? own(e) : e instanceof Error && /^(P0001|42501|22023)$/.test(String(e.code)) ? e.message : null);
const text = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined);
/** One staff request: action read, stop {item | person, why}, resume {id}, owed {item, gave_back}, dispute {dispute, sent} or switch {what: ask | cash | disputes, on}. */
export async function collectAction(d, body) {
    const action = String(body.action ?? '');
    try {
        if (action === 'read')
            return { ok: true, data: await d.read() };
        if (action === 'stop')
            return { ok: true, data: await d.act({ do: 'stop', item: text(body.item, 200), person: text(body.person, 120), why: text(body.why, 300) }) };
        if (action === 'resume' && Number.isSafeInteger(Number(body.id)))
            return { ok: true, data: await d.act({ do: 'resume', id: Number(body.id) }) };
        if (action === 'owed' && Number.isSafeInteger(Number(body.gave_back)))
            return { ok: true, data: await d.act({ do: 'owed', item: text(body.item, 200), gave_back: Number(body.gave_back) }) };
        if (action === 'dispute' && typeof body.sent === 'boolean')
            return { ok: true, data: await d.act({ do: 'dispute', dispute: text(body.dispute, 200), sent: body.sent }) };
        if (action === 'switch' && typeof body.on === 'boolean')
            return { ok: true, data: await d.act({ do: 'switch', what: text(body.what, 20) ?? 'ask', on: body.on }) };
    }
    catch (e) {
        const words = said(e, d.refusal);
        if (!words)
            console.error(`collect ${action}: ${e instanceof Error ? e.message.slice(0, 200) : 'error'}`);
        return { ok: false, error: words ?? 'That did not work. Try again.' };
    }
    return { ok: false, error: 'That action is not available.' };
}
const DOUBT = 'Nobody knows whether the evidence went out. A person looks at the dispute first. Hand this back.';
/** The finance agent answers a card dispute: claimed first, sent once. When nobody knows whether it went out it is marked so, and only a person clears
 *  that. A mark that cannot be written is no harm: a claim nobody reported for 15 minutes counts as unknown too. */
export async function answerDispute(d, dispute) {
    try {
        await d.agent('dispute_claim', { dispute });
    }
    catch (e) {
        return { ok: false, error: said(e) ?? 'That did not work. Hand this back.' };
    }
    const unknown = async (ref) => { await d.agent('dispute_unknown', { dispute, ref }).catch((e) => console.error(`dispute ${dispute} not marked: ${e instanceof Error ? e.message.slice(0, 200) : 'error'}`)); return { ok: false, error: DOUBT }; };
    let r;
    try {
        r = await d.send(dispute);
    }
    catch {
        return unknown();
    }
    if (!r.sent) {
        try {
            await d.agent('dispute_failed', { dispute });
        }
        catch {
            return unknown();
        }
        return { ok: false, error: r.refused };
    }
    try {
        await d.agent('dispute_sent', { dispute, ref: r.ref });
    }
    catch {
        return unknown(r.ref);
    }
    return { ok: true, ref: r.ref };
}
