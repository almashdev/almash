import { createHash } from 'node:crypto';
// REQ-050: the runner's one address on a business site, POST /api/agent {op, args} with the agent's own key as a Bearer token.
// The database checks everything (app.agent_op in sql/role-agents.sql.tmpl); this only carries the call. Only the SHA-256 of the
// key goes to the database, and nothing here is logged.
const H = { 'cache-control': 'no-store' };
const OPS = new Set(['alive', 'academy', 'academy_submit', 'sweep', 'next', 'tools', 'call', 'finish', 'ask_check', 'spend', 'pause_hold', 'site_first', 'lesson_pairs', 'lesson_save', 'learn_cases', 'learn_save', 'quiz', 'quiz_marks']);
const MAX_IN = 100_000;
/** A tool's answer is cut here: a long list costs the agent money and helps nobody. */
export const MAX_ANSWER = 12_000;
const HOLDS = new Set(['sweep', 'next', 'finish', 'pause_hold']);
/** `held` is for a site whose own code sends the email of a reply: it gets the emails of the fixed texts ("we have your message").
 * `op` runs `select app.agent_op(hash, op, args)` as the site's server role and returns its answer. */
export function agentRoute(op, headers = {}, held, first) {
    const say = (body, status = 200) => Response.json(body, { status, headers: { ...H, ...headers } });
    /** Answers the item without an agent when the site can: the same tool, with the same checks, that the agent would use. */
    const siteFirst = async (key, id) => {
        const no = (why) => ({ answered: false, why });
        if (!first)
            return no('this site has no step before the agents');
        const c = (await op(key, 'site_call', { id }))?.call;
        if (!c)
            return no('nothing the site can answer');
        const step = async (tool, args, confirm = false) => (await op(key, 'call', { id, tool, args, confirm }));
        let record;
        for (const [i, r] of c.reads.entries()) {
            const x = await step(r.tool, r.args);
            if (!x?.ok || x.refused)
                return no('the record did not open');
            if (!i)
                record = x.result;
        }
        const a = await first({ kind: c.kind, record });
        if (!a)
            return no('neither the code nor the website AI has the answer');
        const args = { ...c.args, [c.body_key]: a.reply };
        for (const confirm of [false, true]) {
            const x = await step(c.tool, args, confirm);
            if (!x?.ok || x.refused)
                return no(`the checks refused it: ${String(x?.message ?? x?.error ?? 'no answer').slice(0, 200)}`);
        }
        return { answered: true, by: a.by };
    };
    return async function POST(req) {
        const key = /^Bearer (agk_[0-9a-f]{64})$/.exec(req.headers.get('authorization') ?? '')?.[1];
        if (!key)
            return say({ ok: false, error: 'No key' }, 401);
        const raw = await req.text();
        if (raw.length > MAX_IN)
            return say({ ok: false, error: 'Too large' }, 413);
        let body;
        try {
            body = JSON.parse(raw);
        }
        catch {
            return say({ ok: false, error: 'Bad JSON' }, 400);
        }
        if (typeof body?.op !== 'string' || !OPS.has(body.op))
            return say({ ok: false, error: 'Unknown step' }, 400);
        const key256 = createHash('sha256').update(key).digest('hex');
        const args = body.args && typeof body.args === 'object' && !Array.isArray(body.args) ? body.args : {};
        if (body.op === 'site_first')
            return say({ ok: true, ...await siteFirst(key256, args.id).catch(() => ({ answered: false, why: 'the site could not answer' })) });
        const out = await op(key256, body.op, args).catch(() => null);
        if (!out)
            return say({ ok: false, error: 'The site could not answer' }, 503);
        if (held && out.ok && HOLDS.has(body.op)) {
            const { mails = [] } = (await op(key256, 'held', {}).catch(() => null) ?? {});
            for (const m of mails)
                await held(m).catch(() => console.error(`agent ${m.tool}: the email of a fixed text could not be queued`));
        }
        // a refusal's status is the HTTP status; the status of a finished item is part of the answer
        const { status, ...refused } = out, rest = out.ok ? { ...out } : refused;
        if (body.op === 'call')
            for (const k of ['result', 'would_answer']) {
                const text = rest[k] === undefined ? '' : JSON.stringify(rest[k]) ?? '';
                if (text.length > MAX_ANSWER) {
                    rest[k] = text.slice(0, MAX_ANSWER);
                    rest.cut = `Only the first ${MAX_ANSWER} characters. Ask for less.`;
                }
            }
        return say(rest, out.ok ? 200 : status ?? 400);
    };
}
