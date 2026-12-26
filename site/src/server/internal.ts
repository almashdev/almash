import 'server-only';
import { ApiFailure, createInternalHandler, healthPayload, type Route, type RouteContext } from '@kit/internal/handler.ts';
import { decodeCursor, page } from '@kit/internal/envelope.ts';
import { bridgeFailure, parseApprovalAction, parseDoorCall } from '@kit/internal/bridge.ts';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { call, dbCode, dbMessage } from './db';
import { env } from './env';
import { hubKeys } from './sso';

// What the hub reads and does here (hub spec section 7). The kit checks the signature, the actor, the rate limit and the
// envelope; this file maps each route to one database function. /internal is 404 from the internet (Caddy) and signed anyway.
type Row = Record<string, unknown>;
type Cur = { t: string; id: string };
const filters = (ctx: RouteContext, names: string[]) => Object.fromEntries(names.map((n) => [n, ctx.url.searchParams.get(n)]).filter(([, v]) => v !== null && v !== ''));

function list(view: string, sort: string, names: string[], opts: { actor?: boolean } = {}): Route {
  return { actor: opts.actor, async handle(ctx) {
    const c = decodeCursor<Cur>(ctx.cursor);
    const rows = await call<Row[]>('internal_list', view, ctx.limit, c?.t ?? null, c?.id ?? null, filters(ctx, names));
    const p = page(rows, ctx.limit, (r) => ({ t: r[sort], id: r.id }));
    return { data: p.rows, next_cursor: p.next };
  } };
}
const day = (v: string | null, fallback: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fallback);
const today = () => new Date().toISOString().slice(0, 10);
const ZERO = { currency: 'CAD', gross_cents: 0, refunds_cents: 0, fees_cents: 0, net_cents: 0, payouts_cents: 0, outstanding_cents: 0, orders_count: 0, average_order_cents: 0, by_method: {} };

const routes: Record<string, Route> = {
  'GET /health': { async handle() {
    const db = await call<number>('db_schema');
    return { data: healthPayload({ slug: 'almash', version: env.version(), schema: SCHEMA_MARKER, dbSchema: String(db).padStart(4, '0') }) };
  } },
  // who is on the site now (0038), for the hub's Visitors page and its milestone counter
  'GET /live-map': { actor: true, roles: ['admin'], handle: async () => ({ data: await call('live_map_data') }) },
  'GET /meta': { handle: async () => ({ data: await call('internal_meta') }) },
  'GET /changes': { async handle(ctx) {
    const since = ctx.cursor && !Number.isNaN(Date.parse(ctx.cursor)) ? ctx.cursor : null;
    const asOf = new Date().toISOString();
    const [changes, approvals] = await Promise.all([call<Row>('internal_changes', since), call<unknown[]>('internal_approvals')]);
    return { data: { ...changes, approvals }, next_cursor: asOf };
  } },
  'GET /todos': list('todos', 'opened_at', ['status', 'assignee']),
  'GET /alerts': list('alerts', 'raised_at', ['open']),
  'GET /activity': list('activity', 'at', []),
  'GET /leads': list('leads', 'created_at', ['status', 'assignee', 'from', 'to']),
  'GET /orders': list('orders', 'placed_at', ['status', 'assignee', 'from', 'to', 'customer_id']),
  'GET /leads/:id': { actor: true, roles: ['admin', 'staff'], async handle(ctx) {
    const row = await call<Row | null>('internal_lead', ctx.params.id!);
    if (!row) throw new ApiFailure(404, 'not_found', 'That lead was not found.');
    return { data: row };
  } },
  'GET /orders/:id': { async handle(ctx) {
    const row = await call<Row | null>('internal_order', ctx.params.id!);
    if (!row) throw new ApiFailure(404, 'not_found', 'That enquiry was not found.');
    return { data: row };
  } },
  'GET /staff': { handle: async (ctx) => ({ data: (await call<Row[]>('internal_staff')).slice(0, ctx.limit) }) },
  'GET /money/summary': { actor: true, roles: ['admin'], handle: async () => ({ data: ZERO }) },
  'GET /money/days': { async handle(ctx) {
    const to = day(ctx.url.searchParams.get('to'), today());
    const from = day(ctx.url.searchParams.get('from'), to);
    return { data: await call('internal_money_days', from, to) };
  } },
  'GET /customers/changes': { async handle(ctx) {
    const c = decodeCursor<Cur>(ctx.cursor);
    const rows = await call<Row[]>('internal_customers_changes', c?.t ?? null, c?.id ?? null, ctx.limit);
    const p = page(rows, ctx.limit, (r) => ({ t: r.updated_at, id: r.id }));
    return { data: p.rows, next_cursor: p.next };
  } },
  // the shared line's caller lookup: the hub asks every business whether this number is theirs; 404 means it is not
  'GET /customers/lookup': { actor: true, async handle(ctx) {
    const q = filters(ctx, ['id', 'email', 'phone']);
    if (!Object.keys(q).length) throw new ApiFailure(400, 'bad_request', 'Give an id, an email or a phone number.');
    const row = await call<Row | null>('internal_customer_lookup', q);
    if (!row) throw new ApiFailure(404, 'not_found', 'No one here has that contact.');
    return { data: row };
  } },
  'POST /staff/sync': { async handle(ctx) {
    const b = ctx.body as Row | null;
    if (!b || typeof b.staff_id !== 'string' || !/^[0-9a-f-]{36}$/.test(b.staff_id)) throw new ApiFailure(400, 'bad_request', 'A staff id is required.');
    return { data: await call('internal_staff_sync', b) };
  } },
  'POST /staff/revoke': { async handle(ctx) {
    const b = (ctx.body ?? {}) as { sid?: unknown; staff_id?: unknown };
    if (typeof b.sid === 'string' && b.sid.length <= 64) await call('session_revoke', b.sid, 'hub');
    else if (typeof b.staff_id === 'string' && /^[0-9a-f-]{36}$/.test(b.staff_id)) await call('staff_set_active', b.staff_id, false);
    else throw new ApiFailure(400, 'bad_request', 'A session id or a staff id is required.');
    return { data: { ok: true } };
  } },
  // the hub's admin bridge (kit internal/bridge.ts): approvals, and this site's own door for the names it lists
  'GET /approvals': { actor: true, async handle() { return { data: await call('internal_approvals') }; } },
  'GET /door/catalog': { actor: true, async handle() { return { data: await call('hub_catalog') }; } },
  'POST /door': { actor: true, async handle(ctx) {
    const d = parseDoorCall(ctx.body);
    if (d.call.endsWith('_do') && !ctx.idempotencyKey) throw new ApiFailure(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
    try { return { data: await call('hub_door', ctx.actor!.staff_id, d.call, d.name, d.params, ctx.requestId) }; }
    catch (e) { const c = dbCode(e); if (c) throw bridgeFailure(c, dbMessage(e)); throw e; }
  } },
  'POST /actions': { actor: true, roles: ['admin', 'staff'], async handle(ctx) {
    const ap = parseApprovalAction(ctx.body);
    if (ap) {
      try { return { data: await call('internal_approval_decide', ctx.actor!.staff_id, ap.id, ap.approve, ap.reason, ctx.requestId) }; }
      catch (e) { const c = dbCode(e); if (c) throw bridgeFailure(c, dbMessage(e)); throw e; }
    }
    if (!ctx.idempotencyKey || ctx.idempotencyKey.length > 100) throw new ApiFailure(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
    const b = ctx.body as Row | null;
    if (!b || typeof b.action !== 'string' || !b.target || typeof b.target !== 'object') throw new ApiFailure(400, 'bad_request', 'An action and a target are required.');
    try {
      return { data: await call('internal_action', ctx.actor!.staff_id, ctx.idempotencyKey, ctx.requestId, b) };
    } catch (e) {
      const code = dbCode(e);
      if (code === '0A000') throw new ApiFailure(404, 'not_supported', dbMessage(e));
      if (code === 'P0002') throw new ApiFailure(404, 'not_found', dbMessage(e));
      if (code === '23P01') throw new ApiFailure(409, 'conflict', dbMessage(e));
      if (code === '42501') throw new ApiFailure(403, 'forbidden', dbMessage(e));
      if (code === '22023' || code === '22P02') throw new ApiFailure(422, 'invalid', dbMessage(e));
      throw e;
    }
  } }
};

const g = globalThis as unknown as { __internal?: (req: Request) => Promise<Response> };
export const internal = (req: Request): Promise<Response> =>
  (g.__internal ??= createInternalHandler({ slug: 'almash', schemaMarker: SCHEMA_MARKER, keys: env.internalKeys(), hubKeys: hubKeys(), routes }))(req);
