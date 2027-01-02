// Live chat, the server's side (from CarmaCars web/src/server/chat.ts and /api/chat). The business route calls
// `visitorAction(deps, body)` for the visitor widget and `staffAction(deps, by, body)` for the staff inbox; both map one
// JSON request onto the database functions of sql/chat.sql.tmpl (through the business's door) and the agent.
import { pageField } from "../track/shared.js";
import { handoffFor } from "./reply-path.js";
import { isContact } from "./visitor-state.js";
import { asksFor, contactIn, lastAi, nameIn } from "./rules.js";
/** Ends the site's own answer in a chat that still waits for a person. */
export const WAITING_TAIL = 'A team member will still get back to you.';
/** The hand-over for a visitor who already left an email or a phone: it asks for nothing. Without one the database asks for it. */
export const COMING = 'I am getting a team member for you. If you leave, we answer you at the email or phone you gave us.';
const TOKEN = /^[0-9a-f]{64}$/;
/** One visitor request: action open | hello | poll | typing | taste | send | contact | person. Never throws: a failure is `{ok:false}`. */
export async function visitorAction(d, body) {
    const action = String(body.action ?? '');
    const token = typeof body.token === 'string' && TOKEN.test(body.token) ? body.token : '';
    try {
        // what an empty chat shows when it opens: read only, nothing is stored
        if (action === 'hello') {
            const choices = d.choices?.(String(body.page ?? '') || null) ?? [];
            return { ok: true, choices, greeting: choices.length ? d.greeting?.(String(body.page ?? '') || null) ?? null : null };
        }
        if (action === 'open') {
            return await d.db.open({ token, vid: body.vid, page: pageField(body.page, 2000) ?? null, item: body.item, name: body.name, email: body.email, phone: body.phone, greeting: body.greet ? d.greeting?.(String(body.page ?? '') || null) ?? undefined : undefined });
        }
        if (!token)
            return { ok: false, error: 'not_found' };
        if (action === 'poll')
            return await d.db.poll(token, Number(body.after) || 0);
        if (action === 'taste')
            return d.db.taste ? await d.db.taste(token, { item: typeof body.item === 'string' ? body.item.slice(0, 120) : null, liked: typeof body.liked === 'boolean' ? body.liked : null }) : { ok: false, error: 'action' };
        if (action === 'typing')
            return { ok: await d.db.typing(token) };
        if (action === 'contact' && !isContact(body))
            return { ok: false, error: 'contact' };
        if (action === 'contact')
            return await d.db.contact(token, { name: body.name, email: body.email, phone: body.phone });
        if (action === 'person') {
            const known = (await d.db.poll(token, Number.MAX_SAFE_INTEGER)).has_contact === true;
            await d.db.handoff(token, 'asked for a person', known ? COMING : undefined);
            return await d.db.poll(token, Number(body.after) || 0);
        }
        if (action === 'send') {
            const text = String(body.text ?? '').trim().slice(0, 2000);
            const st = await d.db.visitorMessage(token, text);
            if (st.ok && !st.ai && st.facts_only) {
                // the chat waits, and what we asked before (a name, an email) may still come: it is kept, and the request starts like in any chat
                const history = (st.history ?? []).filter((t) => !t.meta?.handoff), asked = asksFor(lastAi(history)?.body ?? '');
                const c = contactIn(text), fresh = { ...(c.email && !st.email ? { email: c.email } : {}), ...(c.phone && !st.phone ? { phone: c.phone } : {}) };
                if (isContact(fresh))
                    await d.db.contact(token, { ...fresh, name: st.name ? undefined : nameIn(text, asked) }).catch(() => undefined);
                // only a contact or a plain name answers our question: "Any update" is neither
                const r = asked && (isContact(c) || nameIn(text, false) || /^\p{Lu}\S+( \p{Lu}\S+){1,2}$/u.test(text) && nameIn(text, true)) ? await d.answer({ history, page: st.page, item: st.item, name: st.name, email: st.email, phone: st.phone }, text).catch(() => null) : null;
                if (r?.reply && (r.model === 'rules' || r.meta.tools.some((t) => t.name === 'start_request'))) {
                    await d.db.aiReply(token, { body: r.reply, meta: r.meta, model: r.model, ok: true, facts_only: true });
                    return await d.db.poll(token, Number(body.after) || 0);
                }
            }
            if (st.ok && !st.ai && st.facts_only && d.known) {
                // a failure here leaves the chat as it was: waiting for a person
                const k = await Promise.resolve().then(() => d.known({ history: st.history ?? [] }, text)).catch(() => null);
                if (!k)
                    return st;
                await d.db.aiReply(token, { body: `${k.reply} ${WAITING_TAIL}`, meta: { tools: [], faq: k.topic }, ok: true, facts_only: true }).catch(() => undefined);
                return await d.db.poll(token, Number(body.after) || 0);
            }
            if (!st.ok || !st.ai)
                return st;
            let result;
            try {
                result = await d.answer({ ...st.tastes, history: st.history ?? [], page: st.page, item: st.item, name: st.name, email: st.email, phone: st.phone }, text);
            }
            catch (e) {
                const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
                await d.db.aiReply(token, { body: null, ok: false, error: `error: ${msg}` });
                await d.db.staffNote(token, `The assistant could not reply (${msg}). Please answer the visitor.`);
                await d.db.handoff(token, 'the assistant is not available', st.email || st.phone ? COMING : undefined);
                return await d.db.poll(token, Number(body.after) || 0);
            }
            if (result.reply) {
                await d.db.aiReply(token, { body: result.reply, meta: result.meta, model: result.model, ok: true });
                // one question is still open: the chat goes on to an agent, under the answer we had
                if (result.handoff)
                    await d.db.handoff(token, result.handoff.reason, result.handoff.hold ?? COMING);
            }
            else {
                const h = handoffFor(result);
                await d.db.aiReply(token, { body: null, model: result.model, ok: result.ok, error: result.error });
                if (h.note)
                    await d.db.staffNote(token, h.note);
                // Instant reply: a visitor we can reach later reads the fixed answer at once; the others read the default words.
                await d.db.handoff(token, h.reason, st.email || st.phone ? h.hold ?? COMING : undefined);
            }
            return await d.db.poll(token, Number(body.after) || 0);
        }
    }
    catch {
        return { ok: false, error: 'server' };
    }
    return { ok: false, error: 'action' };
}
const sum = (s) => { let h = 5381; for (const c of s)
    h = (h * 33 + c.codePointAt(0)) >>> 0; return h.toString(36); };
async function emailAway(db, by, id, body) {
    if (!db.away)
        return;
    try {
        const t = await db.thread(by, { id, after: Number.MAX_SAFE_INTEGER });
        if (typeof t.email !== 'string' || !t.email || t.visitor_online !== false)
            return;
        await db.away({ chat: id, email: t.email, name: typeof t.name === 'string' && t.name ? t.name : null, body, once: `chat_reply:${id}:${Math.floor(Date.now() / 600_000)}:${sum(body)}` });
    }
    catch (e) {
        console.error(`chat ${id}: reply email not queued (${e instanceof Error ? e.name : 'error'})`);
    }
}
const ACTIONS = new Set(['reply', 'take', 'release', 'note', 'typing', 'close', 'reopen']);
/** One staff request (the route has already proved who `by` is): action inbox | counts | thread | reply | take | release | note | typing | close | reopen. */
export async function staffAction(db, by, body) {
    const action = String(body.action ?? '');
    try {
        if (action === 'inbox')
            return await db.inbox(by, { status: body.status, limit: body.limit });
        if (action === 'counts')
            return await db.counts(by);
        if (action === 'thread')
            return await db.thread(by, { id: body.id, after: body.after });
        if (ACTIONS.has(action)) {
            const r = await db.act(by, action, { id: body.id, body: body.body });
            if (action === 'reply' && r.ok)
                await emailAway(db, by, String(body.id), String(body.body ?? '').trim());
            return r;
        }
    }
    catch (e) {
        return { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : 'server' };
    }
    return { ok: false, error: 'action' };
}
