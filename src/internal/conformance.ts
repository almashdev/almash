import { signRequest } from './sign.ts';
import * as B from './bridge.ts';
import * as S from './schemas.ts';
import { staffCalls, type HubPerson } from './staff-routes.ts';

// The contract conformance test (spec 7, "Done when"). Run it against a running app:
//   ALMASH_CONTRACT_BASE=http://localhost:3000 ALMASH_CONTRACT_KEY_ID=hub-to-x-2026a ALMASH_CONTRACT_SECRET=... \
//   ALMASH_CONTRACT_OTHER_KEY_ID=hub-to-y-2026a ALMASH_CONTRACT_OTHER_SECRET=... \
//   ALMASH_CONTRACT_ACTOR_MONEY=<actor jwt of a role that may read money> ALMASH_CONTRACT_ACTOR_NOMONEY=<actor jwt of one that may not> \
//   npx almash-contract-test
// In a repository's CI the actor tokens come from the kit's fake hub (sso/fake-hub.ts).

export interface ConformanceOptions {
  /** How to reach the app: a base URL, or a function (in-process handler). */
  base?: string;
  fetcher?: (req: Request) => Promise<Response>;
  key: { id: string; secret: string };
  /** A key id and secret that belong to another business: its signature must be refused here. */
  otherKey?: { id: string; secret: string };
  actors?: { money?: string; noMoney?: string };
  /** Endpoints the business does not support answer 404 not_supported (leads, for instance). */
  unsupported?: readonly string[];
  /** A person the test database already has as active staff, for a business that makes the row only at the first sign-in. They are
   *  ended and then let back in, so never point this at a live site. Left out: the test adds a made-up person of its own. */
  staffId?: string;
  now?: () => number;
}
export interface Check { name: string; ok: boolean; detail?: string }

const DAY = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);

export async function runConformance(o: ConformanceOptions): Promise<Check[]> {
  const out: Check[] = [];
  const base = o.base ?? 'http://contract.invalid';
  const send = o.fetcher ?? ((r: Request) => fetch(r));
  const now = o.now ?? Date.now;
  const call = async (path: string, init: { method?: string; body?: unknown; key?: { id: string; secret: string }; at?: number; actor?: string; sign?: boolean } = {}) => {
    const method = init.method ?? 'GET';
    const body = init.body === undefined ? '' : JSON.stringify(init.body);
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (init.sign !== false) Object.assign(headers, signRequest({ keyId: (init.key ?? o.key).id, secret: (init.key ?? o.key).secret, method, pathAndQuery: path, body, actor: init.actor, now: init.at ?? now() }));
    if (init.actor) headers['x-almash-actor'] = init.actor;
    const res = await send(new Request(base + path, { method, headers, body: body || undefined }));
    let json: any = null; try { json = await res.json(); } catch { /* not json */ }
    return { res, json };
  };
  const check = (name: string, ok: boolean, detail?: string) => out.push({ name, ok, detail: ok ? undefined : detail });
  const shapeOK = (name: string, v: unknown, shape: S.Shape) => { const p = S.checkShape(v, shape, name); check(`${name} has the documented fields`, p.length === 0, p.slice(0, 3).join('; ')); };
  const supported = (p: string) => !(o.unsupported ?? []).includes(p);
  const P = '/internal/v1';

  // auth
  { const r = await call(`${P}/health`, { sign: false }); check('unsigned request gets 401', r.res.status === 401, `got ${r.res.status}`); }
  { const r = await call(`${P}/health`, { at: now() - 6 * 60_000 }); check('6-minute-old timestamp gets 401', r.res.status === 401, `got ${r.res.status}`); }
  if (o.otherKey) { const r = await call(`${P}/health`, { key: o.otherKey }); check('another business\'s key gets 401', r.res.status === 401, `got ${r.res.status}`); }

  // health, headers, envelope
  const h = await call(`${P}/health`);
  check('GET /health answers 200', h.res.status === 200, `got ${h.res.status}`);
  check('x-almash-contract is v1', h.res.headers.get('x-almash-contract') === 'v1');
  check('x-almash-schema is set', !!h.res.headers.get('x-almash-schema'));
  if (h.json) { check('envelope has data, next_cursor, as_of', 'data' in h.json && 'next_cursor' in h.json && !Number.isNaN(Date.parse(h.json.as_of))); shapeOK('health', h.json.data, S.HEALTH); }
  const errBody = await call(`${P}/no-such-endpoint`);
  check('unknown endpoint is a snake_case error', errBody.res.status === 404 && /^[a-z_]+$/.test(errBody.json?.error?.code ?? ''), JSON.stringify(errBody.json));

  const meta = await call(`${P}/meta`);
  check('GET /meta answers 200', meta.res.status === 200);
  if (meta.json) shapeOK('meta', meta.json.data, S.META);

  const ch = await call(`${P}/changes`);
  check('GET /changes answers 200', ch.res.status === 200, `got ${ch.res.status}`);
  if (ch.json?.data) {
    shapeOK('changes', ch.json.data, S.CHANGES);
    for (const t of (ch.json.data.todos ?? []).slice(0, 3)) shapeOK('changes.todo', t, S.TODO);
    for (const t of (ch.json.data.alerts ?? []).slice(0, 3)) shapeOK('changes.alert', t, S.ALERT);
    for (const t of (ch.json.data.approvals ?? []).slice(0, 3)) shapeOK('changes.approval', t, B.APPROVAL);
  }

  // lists, paging
  const lists: Array<[string, S.Shape]> = [['/todos?status=open', S.TODO], ['/alerts?open=1', S.ALERT], ['/activity', S.ACTIVITY], ['/leads', { ...S.LEAD, ...S.LEAD_MORE }], ['/orders', S.ORDER], ['/staff', S.STAFF]];
  for (const [path, shape] of lists) {
    const name = path.split('?')[0]!;
    const r = await call(`${P}${path}`, { actor: o.actors?.money });
    if (!supported(name)) { check(`GET ${name} answers 404 not_supported`, r.res.status === 404 && r.json?.error?.code === 'not_supported', `got ${r.res.status}`); continue; }
    check(`GET ${name} answers 200`, r.res.status === 200, `got ${r.res.status}`);
    if (r.res.status !== 200) continue;
    const rows = r.json.data as unknown[];
    check(`GET ${name} returns a list with a cursor field`, Array.isArray(rows) && 'next_cursor' in r.json);
    for (const row of rows.slice(0, 3)) shapeOK(name, row, shape);
    if (name === '/orders') for (const row of rows.slice(0, 3)) check('orders.status_group is one of the five groups', (S.STATUS_GROUPS as readonly string[]).includes((row as any).status_group));
    const small = await call(`${P}${path}${path.includes('?') ? '&' : '?'}limit=1`, { actor: o.actors?.money });
    check(`GET ${name}?limit=1 returns at most one row`, small.res.status === 200 && small.json.data.length <= 1);
    if (small.json?.next_cursor) {
      const next = await call(`${P}${path}${path.includes('?') ? '&' : '?'}limit=1&cursor=${encodeURIComponent(small.json.next_cursor)}`, { actor: o.actors?.money });
      check(`GET ${name} second page differs from the first`, next.res.status === 200 && JSON.stringify(next.json.data) !== JSON.stringify(small.json.data));
    }
    const big = await call(`${P}${path}${path.includes('?') ? '&' : '?'}limit=9999`, { actor: o.actors?.money });
    check(`GET ${name}?limit=9999 is capped at 200`, big.res.status === 200 && big.json.data.length <= 200);
  }

  // money
  const from = DAY(-30), to = DAY(0);
  if (o.actors?.money) {
    const m = await call(`${P}/money/summary?from=${from}&to=${to}`, { actor: o.actors.money });
    check('GET /money/summary answers 200 for a finance actor', m.res.status === 200, `got ${m.res.status}`);
    if (m.res.status === 200) shapeOK('money.summary', m.json.data, S.MONEY_SUMMARY);
    const d = await call(`${P}/money/days?from=${from}&to=${to}`);
    check('GET /money/days answers 200 without an actor (sync)', d.res.status === 200, `got ${d.res.status}`);
    if (d.res.status === 200) for (const row of d.json.data.slice(0, 3)) shapeOK('money.days', row, S.MONEY_DAY);
  }
  if (o.actors?.noMoney) {
    const m = await call(`${P}/money/summary?from=${from}&to=${to}`, { actor: o.actors.noMoney });
    check('an actor whose role may not read money gets 403 on /money/summary', m.res.status === 403, `got ${m.res.status}`);
  }

  // customers
  const cc = await call(`${P}/customers/changes`);
  check('GET /customers/changes answers 200', cc.res.status === 200, `got ${cc.res.status}`);
  if (cc.res.status === 200) { check('customers/changes is at most 200 per page', cc.json.data.length <= 200); for (const row of cc.json.data.slice(0, 3)) shapeOK('customers.changes', row, S.CUSTOMER_CHANGE); }

  // no personal fields in titles and summaries
  const act = await call(`${P}/activity?limit=50`, { actor: o.actors?.money });
  if (act.res.status === 200) check('activity summaries carry no email address or phone number', (act.json.data as Array<{ summary: string }>).every((r) => /^[^@]*$/.test(r.summary) && !/\d{3}[\s.-]?\d{3}[\s.-]?\d{4}/.test(r.summary)));

  // the live map (optional): a brand without it answers 404 and the hub lists it as not connected yet
  const lm = await call(`${P}/live-map`, { actor: o.actors?.money });
  const noMap = lm.res.status === 404 || lm.res.status === 403 || (lm.res.status === 401 && !o.actors?.money);
  check('GET /live-map (optional) answers 200, or that there is none', lm.res.status === 200 || noMap, `got ${lm.res.status}`);
  if (lm.res.status === 200) {
    shapeOK('live-map', lm.json.data, S.LIVE_MAP);
    check('live-map carries no email address', !/[^\s"@]+@[^\s"@]+\.[a-z]{2,}/i.test(JSON.stringify(lm.json.data)));
  }

  // what was agreed in a call (optional): a business without it answers 404 and the hub asks again later. Nobody has this number.
  const steps = { event_id: '00000000-0000-4000-8000-000000000000', phone: '+15550100000', ended_at: new Date(now()).toISOString(), summary: 'Contract test.', steps: ['Nothing to do.'] };
  const cs = await call(`${P}/calls/steps`, { method: 'POST', body: steps });
  check('POST /calls/steps (optional) answers 200, or that there is none', cs.res.status === 200 || cs.res.status === 404, `got ${cs.res.status}`);
  if (cs.res.status === 200) {
    shapeOK('calls.steps', cs.json.data, S.CALL_STEPS);
    check('calls.steps takes nothing for a number nobody has', cs.json.data?.taken === false);
    if (cs.json.data?.why !== 'phone_line_not_used') {
      const no = await call(`${P}/calls/steps`, { method: 'POST', body: { ...steps, phone: '555' } });
      check('POST /calls/steps refuses a number that is not in E.164 form', no.res.status === 400, `got ${no.res.status}`);
    }
  }

  // staff state calls: the messages the hub sends (staffCalls). Who it ends is off the list at once
  const listed = async (id: string) => {
    for (let cursor: string | null = '', n = 0; cursor !== null && n < 20; n++) {
      const r = await call(`${P}/staff?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { actor: o.actors?.money });
      const row = (Array.isArray(r.json?.data) ? r.json.data : []).find((x: { staff_id?: string }) => x.staff_id === id);
      if (row) return row as { role?: string };
      cursor = r.json?.next_cursor ?? null;
    }
    return null;
  };
  const tell = async (p: HubPerson) => { let ok = true; for (const c of staffCalls(p)) { const r = await call(P + c.path, { method: 'POST', body: c.body }); ok = ok && r.res.status === 200; } return ok; };
  const roles = (meta.json?.data?.roles ?? []) as Array<string | { role?: string; is_admin?: boolean }>;
  const plain = roles.map((r) => (typeof r === 'string' ? r : r.role ?? '')).filter(Boolean);
  const staffId = o.staffId ?? '00000000-0000-4000-8000-0000000c0de5';
  const was = o.staffId ? await listed(staffId) : null;
  const person: HubPerson = { staff_id: staffId, email: 'contract-person@example.test', name: 'Contract Person', role: was?.role ?? plain.find((r) => r !== 'admin') ?? plain[0] ?? 'admin', functions: [], mv: Math.floor((o.now?.() ?? Date.now()) / 1000), status: 'active' };   // mv: higher than in an earlier run
  check('POST /staff/sync takes one flat person', await tell(person));
  check('GET /staff lists an active person (a business that adds them at the first sign-in gives staffId)', !!(await listed(staffId)));
  check('POST /staff/sync and /staff/revoke take a person who left, by staff_id', await tell({ ...person, mv: person.mv! + 1, status: 'ended' }));
  check('a person who left is off GET /staff at once', !(await listed(staffId)));
  await tell(person);
  check('an older message (a lower mv) does not bring them back', !(await listed(staffId)));
  if (o.staffId) { await tell({ ...person, mv: person.mv! + 2 }); check('a person who is let back in is listed again', !!(await listed(staffId))); }
  const unread = await call(`${P}/staff/sync`, { method: 'POST', body: { staff_id: staffId } });
  check('POST /staff/sync refuses a message it cannot read', unread.res.status === 400, `got ${unread.res.status}`);
  const rev = await call(`${P}/staff/revoke`, { method: 'POST', body: { sid: '00000000-0000-0000-0000-000000000000' } });
  check('POST /staff/revoke is idempotent for an unknown session', rev.res.status === 200, `got ${rev.res.status}`);

  // actions need an actor first (401 actor_required: the handler checks the actor before the route runs), then an idempotency key (400)
  const action = { action: 'todo.close', target: { kind: 'todo', id: 'x' }, params: {} };
  const act0 = await call(`${P}/actions`, { method: 'POST', body: action });
  check('POST /actions without an actor gets 401 actor_required', act0.res.status === 401 && act0.json?.error?.code === 'actor_required', `got ${act0.res.status} ${act0.json?.error?.code ?? ''}`);
  if (o.actors?.money) {
    const act1 = await call(`${P}/actions`, { method: 'POST', body: action, actor: o.actors.money });
    check('POST /actions with an actor and no Idempotency-Key gets 400', act1.res.status === 400, `got ${act1.res.status}`);
  }
  return out;
}

export function report(checks: Check[]): { passed: number; failed: number; text: string } {
  const failed = checks.filter((c) => !c.ok);
  return { passed: checks.length - failed.length, failed: failed.length, text: checks.map((c) => `${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.detail ? `  (${c.detail})` : ''}`).join('\n') };
}
