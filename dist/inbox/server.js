// One inbox for staff, the server's side (REQ-150). The business route proves who asks and calls inboxAction; sql/inbox.sql.tmpl decides
// what they may read and do. An email goes by the door staff already use for leads (app.lead_email_send), an answer in a chat by kit chat,
// which also emails it when the visitor left.
import { staffAction } from "../chat/server.js";
import { sendLeadEmail } from "../email/lead-email.js";
const pick = (b, keys) => Object.fromEntries(keys.filter((k) => typeof b[k] === 'string' && b[k] !== '' || typeof b[k] === 'number').map((k) => [k, b[k]]));
/** One staff request: action read (what: list | thread | history | find), do (do: link | unlink | take | release | done | undone | reply) or email. */
export async function inboxAction(d, body) {
    const action = String(body.action ?? '');
    try {
        if (action === 'read')
            return { ok: true, data: await d.read(pick(body, ['what', 'tab', 'q', 'from', 'c', 'person', 'only', 'before'])) };
        if (action === 'email') {
            const r = await sendLeadEmail({ brand: d.email.brand, from: d.email.from, send: d.email.send, refusal: d.refusal, id: String(body.id ?? '').slice(0, 80), to: String(body.to ?? '').slice(0, 300), subject: String(body.subject ?? ''), body: String(body.body ?? '') });
            return r.ok ? { ok: true } : { ok: false, error: r.message };
        }
        if (action === 'do') {
            const p = pick(body, ['do', 'c', 'conv', 'to', 'at', 'channel', 'id', 'body']);
            if (p.do === 'reply' && p.channel === 'chat' && d.chat) {
                let refused = null;
                const r = await staffAction({ ...d.chat, act: async () => { try {
                        return (await d.act(p));
                    }
                    catch (e) {
                        refused = e;
                        return { ok: false };
                    } } }, d.by, { action: 'reply', id: p.id, body: p.body });
                if (refused)
                    throw refused;
                return r;
            }
            return { ok: true, data: await d.act(p) };
        }
    }
    catch (e) {
        const said = d.refusal ? d.refusal(e) : e instanceof Error && /^(P0001|42501|22023)$/.test(String(e.code)) ? e.message : null;
        if (!said)
            console.error(`inbox ${action}: ${e instanceof Error ? e.message.slice(0, 200) : 'error'}`);
        return { ok: false, error: said ?? 'That did not work. Try again.' };
    }
    return { ok: false, error: 'action' };
}
