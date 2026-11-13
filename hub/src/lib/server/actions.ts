import 'server-only';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { arr, call, dbMessage, json } from '../db/repo.ts';
import { hashPassword, newSetupPassword } from '../auth/password.ts';
import { callBusiness } from './bizclient.ts';
import { actorFor } from './actor.ts';
import { newServiceKey } from './keys.ts';
import { pushRevoke, pushStaff, type StaffPayload } from './push.ts';
import type { Session } from './session.ts';

// Every button in the portal runs one named action here (the Act control, ui/Act.tsx). Each validates its payload, the
// database decides (owner checks, visibility, rules), and its refusal is shown as written. Business actions (7.5) go
// to that business with an actor token and an idempotency key; nothing here moves money (D7).
export type ActResult = { ok: true; data?: unknown; show?: string } | { ok: false; message: string; fieldErrors?: Record<string, string> };
type Handler = (s: Session, p: unknown) => Promise<ActResult>;

const slug = z.string().regex(/^[a-z]{3,12}$/);
const id = z.string().min(1).max(128);
const uuid = z.string().uuid();
const text = (max: number) => z.string().trim().min(1).max(max);
const ok = (data?: unknown, show?: string): ActResult => ({ ok: true, data, show });

const BIZ_ACTIONS = ['todo.close', 'todo.assign', 'todo.snooze', 'lead.assign', 'lead.note', 'lead.status', 'order.note'] as const;
const bizSchema = z.object({ business: slug, id, staff_id: uuid.optional(), until: z.string().datetime({ offset: true }).optional(), text: z.string().max(2000).optional(),
  status: z.string().max(40).optional(), note: z.string().max(2000).optional(), reason: z.string().max(500).optional() });

function bizAction(action: (typeof BIZ_ACTIONS)[number]): Handler {
  return async (s, raw) => {
    const p = bizSchema.parse(raw);
    if (action === 'todo.snooze' && p.until && Date.parse(p.until) - Date.now() > 7 * 86_400_000) return { ok: false, message: 'Snooze for at most 7 days.' };
    const actor = await actorFor(s.sid, p.business);
    if (!actor) return { ok: false, message: 'You have no access to that business.' };
    const params: Record<string, unknown> = {};
    if (p.staff_id) params.staff_id = p.staff_id;
    if (p.until) params.until = p.until;
    if (p.text) params.text = p.text;
    if (p.status) params.status = p.status;
    if (p.note) params.note = p.note;
    const requestId = randomUUID();
    const r = await callBusiness<{ ok: boolean; result?: unknown; audit_id?: string }>(p.business, 'POST', '/actions', {
      actor, idempotencyKey: randomUUID(), requestId,
      body: { action, target: { kind: action.split('.')[0], id: p.id }, params, reason: p.reason }
    });
    if (!r.ok) return { ok: false, message: r.message };
    await call('todo_after_action', s.staff_id, p.business, p.id, action, json(params), String(r.data?.audit_id ?? ''), requestId);
    return ok(r.data);
  };
}

async function pushAll(list: unknown) {
  const items = (Array.isArray(list) ? list : list ? [list] : []) as StaffPayload[];
  const res = await pushStaff(items);
  return res.filter((x) => !x.ok).map((x) => x.business);
}
const pushNote = (failed: string[]) => (failed.length ? ` Not yet told: ${failed.join(', ')} (they catch up within 5 minutes).` : '');

const H: Record<string, Handler> = {
  ...Object.fromEntries(BIZ_ACTIONS.map((a) => [a, bizAction(a)])),

  'alerts.seen': async (s, raw) => {
    const p = z.object({ business: slug.optional(), id: id.optional() }).parse(raw ?? {});
    return ok(await call('alert_mark_seen', s.staff_id, p.business ?? null, p.id ?? null));
  },

  // owner: staff (6.6 Staff)
  'staff.invite': async (s, raw) => {
    const p = z.object({ email: z.string().email().max(200), name: text(120), phone: z.string().regex(/^\+[1-9]\d{6,14}$/).optional().or(z.literal('')).nullable() }).parse(raw);
    const pw = newSetupPassword();
    await call('staff_invite', s.staff_id, p.email, p.name, p.phone ?? null, await hashPassword(pw));
    return ok(null, `Setup password for ${p.email}: ${pw} (shown once; they set up their authenticator at first sign-in)`);
  },
  'staff.grant': async (s, raw) => {
    // the Staff page sends one "business:role" pick
    const r0 = (raw ?? {}) as Record<string, unknown>;
    const [pb, pr] = typeof r0.pick === 'string' ? r0.pick.split(':') : [];
    const p = z.object({ staff: uuid, business: slug, role: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/), functions: z.array(z.string().max(40)).max(20).optional() })
      .parse({ ...r0, business: r0.business ?? pb, role: r0.role ?? pr });
    const payload = await call('membership_grant', s.staff_id, p.staff, p.business, p.role, arr(p.functions ?? []));
    return ok(null, `Granted.${pushNote(await pushAll(payload))}`);
  },
  'staff.end': async (s, raw) => {
    const p = z.object({ staff: uuid, business: slug }).parse(raw);
    const payload = await call('membership_end', s.staff_id, p.staff, p.business);
    return ok(null, `Access ended.${pushNote(await pushAll(payload))}`);
  },
  'staff.status': async (s, raw) => {
    const p = z.object({ staff: uuid, status: z.enum(['active', 'suspended', 'ended']) }).parse(raw);
    const payload = await call('staff_set_status', s.staff_id, p.staff, p.status);
    return ok(null, `Saved.${pushNote(await pushAll(payload))}`);
  },
  'staff.reset2fa': async (s, raw) => {
    const p = z.object({ staff: uuid }).parse(raw);
    const r = await call<{ email: string; push: StaffPayload[] }>('second_factor_reset', s.staff_id, p.staff);
    await pushRevoke(r.push.map((x) => x.business), { staff_id: p.staff });
    console.info(`[hub] second factor reset for staff ${p.staff}; notice to send to their email`);
    return ok(null, `Reset. ${r.email} sets up a new authenticator at next sign-in.`);
  },
  'session.revoke': async (s, raw) => {
    const p = z.object({ session: uuid }).parse(raw);
    const r = await call<{ businesses: string[] }>('session_revoke', s.staff_id, p.session);
    await pushRevoke(r.businesses, { sid: p.session });
    return ok(null, 'Session ended everywhere.');
  },

  // owner: businesses
  'business.save': async (s, raw) => {
    const p = z.object({ slug, name: text(80), internal_url: z.string().regex(/^https?:\/\/[a-z0-9.-]+(:\d+)?$/), public_url: z.string().regex(/^https:\/\/[a-z0-9.-]+$/),
      sso_redirect: z.string().url().max(300), status: z.enum(['setup', 'live', 'paused']), sort: z.coerce.number().int().min(0).max(1000).optional() }).parse(raw);
    await call('business_save', s.staff_id, p.slug, p.name, p.internal_url, p.public_url, p.sso_redirect, p.status, p.sort ?? 100);
    return ok();
  },
  'business.key': async (s, raw) => {
    const p = z.object({ business: slug, direction: z.enum(['hub_to_biz', 'biz_to_hub']) }).parse(raw);
    if (!s.is_owner) return { ok: false, message: 'Only the owner can do this.' };
    const k = await newServiceKey(s.staff_id, p.business, p.direction);
    return ok(null, `Key ${k.keyId}: ${k.secret} (shown once; put it in the business's env file; the previous key keeps working for 24 hours)`);
  },

  // hiring
  'hire.add': async (s, raw) => {
    const p = z.object({ business: slug, role: z.string().max(31), name: text(120), email: z.string().email().max(200), phone: z.string().regex(/^\+[1-9]\d{6,14}$/).optional().or(z.literal('')).nullable(), source: z.string().max(60).optional().nullable() }).parse(raw);
    return ok(await call('hire_add', s.staff_id, p.business, p.role, p.name, p.email, p.phone || null, p.source ?? null));
  },
  'hire.move': async (s, raw) => {
    const p = z.object({ id: uuid, stage: z.enum(['applied', 'screen', 'interview', 'offer', 'declined', 'withdrawn']).optional().nullable(), note: z.string().max(2000).optional().nullable(),
      score: z.coerce.number().int().min(0).max(100).optional().nullable(), next_step: z.string().max(200).optional().nullable(), next_at: z.string().datetime({ offset: true }).optional().nullable() }).parse(raw);
    await call('hire_move', s.staff_id, p.id, p.stage ?? null, p.note ?? null, p.score ?? null, p.next_step ?? null, p.next_at ?? null);
    return ok();
  },
  'hire.make': async (s, raw) => {
    const p = z.object({ id: uuid }).parse(raw);
    const pw = newSetupPassword();
    const r = await call<{ staff_id: string; new_account: boolean; push: StaffPayload }>('hire_make_staff', s.staff_id, p.id, await hashPassword(pw));
    const failed = await pushAll(r.push);
    return ok(r, r.new_account ? `Hired. Setup password: ${pw} (shown once).${pushNote(failed)}` : `Hired; their existing account got the role.${pushNote(failed)}`);
  },

  // directory (6.7): link decisions are staff actions, audited in SQL
  'person.decide': async (s, raw) => {
    const p = z.object({ id: z.coerce.number().int().positive(), decision: z.enum(['linked', 'rejected']) }).parse(raw);
    await call('suggestion_decide', s.staff_id, p.id, p.decision);
    return ok();
  },
  'person.unlink': async (s, raw) => {
    const p = z.object({ business: slug, customer_id: id }).parse(raw);
    await call('person_unlink', s.staff_id, p.business, p.customer_id);
    return ok();
  },
  'person.merge': async (s, raw) => {
    const p = z.object({ from: uuid, into: uuid }).parse(raw);
    await call('person_merge', s.staff_id, p.from, p.into);
    return ok();
  },

  // the shared phone line (0007): brand on every call and note
  'call.brand': async (s, raw) => {
    const p = z.object({ event: uuid, business: slug }).parse(raw);
    await call('comms_set_brand', s.staff_id, p.event, p.business);
    return ok();
  },
  'call.note': async (s, raw) => {
    const p = z.object({ event: uuid.optional().nullable(), other_e164: z.string().regex(/^\+[1-9]\d{6,14}$/).optional().nullable(), business: slug, text: text(2000) }).parse(raw);
    if (!p.event && !p.other_e164) return { ok: false, message: 'A call or a number is needed.' };
    return ok(await call('comms_note_add', s.staff_id, p.event ?? null, p.other_e164 ?? null, p.business, p.text));
  },
  'script.save': async (s, raw) => {
    const p = z.object({ business: slug, greeting: text(300), lines: z.array(z.string().trim().min(1).max(200)).max(20).optional() }).parse(raw);
    await call('brand_script_save', s.staff_id, p.business, p.greeting, json(p.lines ?? []));
    return ok();
  },
  'line.save': async (s, raw) => {
    const p = z.object({ id: z.string().regex(/^[a-z0-9-]{3,40}$/), e164: z.string().regex(/^\+[1-9]\d{6,14}$/), label: text(80),
      brands: z.array(z.string().regex(/^[a-z]{3,12}(:[0-9])?$/)).max(10) }).parse(raw);
    const brands = p.brands.map((b) => { const [business, d] = b.split(':'); return { business, menu_digit: d === undefined ? null : Number(d) }; });
    await call('comms_line_save', s.staff_id, p.id, p.e164, p.label, json(brands));
    return ok();
  },

  'audit.check': async (s) => {
    const good = await call<boolean>('portal_audit_check', s.staff_id);
    return good ? ok(true, 'The chain is intact.') : { ok: false, message: 'The chain is broken: a row was changed or removed. Treat this as urgent.' };
  }
};

export async function runAction(s: Session, action: string, payload: unknown): Promise<ActResult> {
  const h = Object.hasOwn(H, action) ? H[action] : undefined;
  if (!h) return { ok: false, message: 'Unknown action.' };
  try {
    return await h(s, payload);
  } catch (e) {
    if (e instanceof z.ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const i of e.issues) fieldErrors[String(i.path[0] ?? 'form')] = i.message;
      return { ok: false, message: 'Check the highlighted fields.', fieldErrors };
    }
    return { ok: false, message: dbMessage(e) };
  }
}

export const ACTION_NAMES = Object.keys(H);
