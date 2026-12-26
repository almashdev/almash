import { createHash } from 'node:crypto';
// REQ-050: the runner's one address on a business site, POST /api/agent {op, args} with the agent's own key as a Bearer token.
// The database checks everything (app.agent_op in sql/role-agents.sql.tmpl); this only carries the call. Only the SHA-256 of the
// key goes to the database, and nothing here is logged.
const H = { 'cache-control': 'no-store' };
const OPS = new Set(['alive', 'academy', 'academy_submit', 'sweep', 'next', 'tools', 'call', 'finish', 'spend', 'pause_hold']);
const MAX_IN = 100_000;
/** A tool's answer is cut here: a long list costs the agent money and helps nobody. */
export const MAX_ANSWER = 12_000;
type Out = { ok: boolean; status?: number; result?: unknown; [k: string]: unknown };

/** `op` runs `select app.agent_op(hash, op, args)` as the site's server role and returns its answer. */
export function agentRoute(op: (keyHash: string, op: string, args: Record<string, unknown>) => Promise<unknown>, headers: Record<string, string> = {}) {
  const say = (body: unknown, status = 200) => Response.json(body, { status, headers: { ...H, ...headers } });
  return async function POST(req: Request): Promise<Response> {
    const key = /^Bearer (agk_[0-9a-f]{64})$/.exec(req.headers.get('authorization') ?? '')?.[1];
    if (!key) return say({ ok: false, error: 'No key' }, 401);
    const raw = await req.text();
    if (raw.length > MAX_IN) return say({ ok: false, error: 'Too large' }, 413);
    let body: { op?: unknown; args?: unknown } | null;
    try { body = JSON.parse(raw); } catch { return say({ ok: false, error: 'Bad JSON' }, 400); }
    if (typeof body?.op !== 'string' || !OPS.has(body.op)) return say({ ok: false, error: 'Unknown step' }, 400);
    const args = body.args && typeof body.args === 'object' && !Array.isArray(body.args) ? body.args as Record<string, unknown> : {};
    const out = await op(createHash('sha256').update(key).digest('hex'), body.op, args).catch(() => null) as Out | null;
    if (!out) return say({ ok: false, error: 'The site could not answer' }, 503);
    // a refusal's status is the HTTP status; the status of a finished item is part of the answer
    const { status, ...refused } = out, rest: Out = out.ok ? { ...out } : refused as Out;
    if (body.op === 'call') for (const k of ['result', 'would_answer']) {
      const text = rest[k] === undefined ? '' : JSON.stringify(rest[k]) ?? '';
      if (text.length > MAX_ANSWER) { rest[k] = text.slice(0, MAX_ANSWER); rest.cut = `Only the first ${MAX_ANSWER} characters. Ask for less.`; }
    }
    return say(rest, out.ok ? 200 : status ?? 400);
  };
}
