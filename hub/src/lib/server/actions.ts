import { readScripts } from '../phone/script-text.ts';
import { FOUND_QUESTIONS } from '@/content/found-questions';
import { GROWTH_POSTS } from '@/content/growth-posts';
import 'server-only';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { arr, call, dbMessage, json } from '../db/repo.ts';
import { hashPassword, newSetupPassword } from '../auth/password.ts';
import { callBusiness } from './bizclient.ts';
import { actorFor } from './actor.ts';
import { newServiceKey } from './keys.ts';
import { seal } from '../crypto/enc.ts';
import { env } from './env.ts';
import { calls } from './meet.ts';
import { NOTE_MAX } from '../phone/types.ts';
import { pushRevoke, pushStaff, type StaffPayload } from './push.ts';
import { connectQuo, removeQuoKey, saveQuoKey } from './quo.ts';
import { sendOut, whatsappKeys } from './send-text.ts';
import { quoE164 } from '../../../../packages/kit/src/comms/quo.ts';
import { composeText } from '../../../../packages/kit/src/comms/messages.ts';
import { picked, plainIssue } from '../ui/choices.ts';
import { SNOOZES, snoozeUntil } from '../ui/snooze.ts';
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
  for: z.enum(SNOOZES).optional(), status: z.string().max(40).optional(), note: z.string().max(2000).optional(), reason: z.string().max(500).optional() });

function bizAction(action: (typeof BIZ_ACTIONS)[number]): Handler {
  return async (s, raw) => {
    const p = bizSchema.parse(raw);
    if (action === 'todo.snooze' && p.for) p.until = snoozeUntil(p.for, new Date());
    if (action === 'todo.snooze' && p.until && Date.parse(p.until) - Date.now() > 7 * 86_400_000) return { ok: false, message: 'Snooze for at most 7 days.' };
    const actor = await actorFor(s.sid, p.business);
    if (!actor) return { ok: false, message: 'You have no access to that business.' };
    // asked before anything is sent: may this person see that To do, and give work to someone else (0034, 0035)
    if (action.startsWith('todo.')) await call('todo_check', s.staff_id, p.business, p.id);
    if (p.staff_id && p.staff_id !== s.staff_id) {
      const team = await call<Record<string, Array<[string, string]>>>('portal_team', s.staff_id);
      if (!team[p.business]?.some(([who]) => who === p.staff_id)) return { ok: false, message: 'Only an admin of that business can give this to someone who works there.' };
    }
    const params: Record<string, unknown> = {};
    if (p.staff_id) params.staff_id = p.staff_id;
    if (p.until) params.until = p.until;
    if (p.text) params.text = p.text;
    if (p.status) params.status = p.status;
    if (p.note) params.note = p.note;
    const requestId = randomUUID();
    // the hub's own To dos (ext_id hub:..., such as the reply watch's) are changed here; the business never had them
    if (action.startsWith('todo.') && p.id.startsWith('hub:')) {
      await call('todo_after_action', s.staff_id, p.business, p.id, action, json(params), '', requestId);
      return ok();
    }
    const r = await callBusiness<{ ok: boolean; result?: unknown; audit_id?: string }>(p.business, 'POST', '/actions', {
      actor, idempotencyKey: randomUUID(), requestId,
      body: { action, target: { kind: action.split('.')[0], id: p.id }, params, reason: p.reason }
    });
    if (!r.ok) return { ok: false, message: r.message };
    await call('todo_after_action', s.staff_id, p.business, p.id, action, json(params), String(r.data?.audit_id ?? ''), requestId);
    return ok(r.data);
  };
}

// Approvals (0015): the business decides through its own door; the hub's own hiring decisions run here. A money item
// is never sent (app.approval_check refuses it, and the business refuses it again).
type Decided = { business: string; id: string; ok: boolean; message?: string };
async function decideOne(s: Session, business: string, id: string, approve: boolean, reason: string | null): Promise<Decided> {
  try {
    if ((await call<string>('approval_check', s.staff_id, business, id)) === 'hire') {
      await call('application_decide', s.staff_id, id.slice('application:'.length), approve, reason);
      return { business, id, ok: true };
    }
    const actor = await actorFor(s.sid, business);
    if (!actor) return { business, id, ok: false, message: 'You have no access to that business.' };
    const requestId = randomUUID();
    const r = await callBusiness<{ ok?: boolean; audit_id?: string }>(business, 'POST', '/actions', {
      actor, idempotencyKey: randomUUID(), requestId,
      body: { action: approve ? 'approval.approve' : 'approval.decline', target: { kind: 'approval', id }, params: {}, reason: reason ?? undefined }
    });
    if (!r.ok) return { business, id, ok: false, message: r.message };
    await call('approval_after_action', s.staff_id, business, id, approve, reason, String(r.data?.audit_id ?? ''), requestId);
    return { business, id, ok: true };
  } catch (e) {
    return { business, id, ok: false, message: dbMessage(e) };
  }
}
const approvalItem = z.object({ business: slug, id: z.string().regex(/^[a-z_]{2,20}:[A-Za-z0-9_-]{1,64}$/) });
const reasonOf = (approve: boolean, r?: string | null) => {
  const t = (r ?? '').trim().slice(0, 1000) || null;
  if (!approve && (!t || t.length < 3)) throw new z.ZodError([{ code: 'custom', path: ['reason'], message: 'Say why it is declined.', input: r }]);
  return t;
};
/** Several at once: in parallel, at most 4 calls at a time per business, each answered on its own. */
async function decideMany(s: Session, items: Array<{ business: string; id: string }>, approve: boolean, reason: string | null): Promise<Decided[]> {
  const byBiz = new Map<string, string[]>();
  for (const i of items) byBiz.set(i.business, [...(byBiz.get(i.business) ?? []), i.id]);
  const out: Decided[] = [];
  await Promise.all([...byBiz.entries()].map(async ([b, ids]) => {
    const queue = [...ids];
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
      for (let id = queue.shift(); id; id = queue.shift()) out.push(await decideOne(s, b, id, approve, reason));
    }));
  }));
  return out;
}

async function pushAll(list: unknown) {
  const items = (Array.isArray(list) ? list : list ? [list] : []) as StaffPayload[];
  const res = await pushStaff(items);
  return res.filter((x) => !x.ok).map((x) => x.business);
}
const pushNote = (failed: string[]) => (failed.length ? ` Not yet told: ${failed.join(', ')} (they catch up within 5 minutes).` : '');

const H: Record<string, Handler> = {
  ...Object.fromEntries(BIZ_ACTIONS.map((a) => [a, bizAction(a)])),

  // several To dos at once: each is checked, sent and answered on its own
  'todo.bulk': async (s, raw) => {
    const p = z.object({ items: z.array(z.object({ business: slug, id })).min(1).max(100), do: z.enum(['close', 'assign', 'snooze']), for: z.enum(SNOOZES).optional() }).parse(raw);
    const one = bizAction(`todo.${p.do}`), queue = [...p.items], failed: string[] = [];
    await Promise.all(Array.from({ length: Math.min(8, queue.length) }, async () => {
      for (let x = queue.shift(); x; x = queue.shift()) {
        const r = await one(s, { ...x, ...(p.do === 'assign' ? { staff_id: s.staff_id } : {}), ...(p.for ? { for: p.for } : {}) }).catch((e): ActResult => ({ ok: false, message: dbMessage(e) }));
        if (!r.ok) failed.push(r.message);
      }
    }));
    return failed.length ? { ok: false, message: `${p.items.length - failed.length} done, ${failed.length} not done: ${failed[0]}` } : ok();
  },

  // Report a bug (0016): an Admin triages a hub bug report (status, notes, the release that fixed it)
  'bug.update': async (s, raw) => {
    const p = z.object({ id: uuid, status: z.enum(['new', 'triaged', 'fixed', 'wont_fix']).optional(), note: z.string().max(8000).optional(), fixed_in: z.string().max(40).optional() }).parse(raw);
    await call('bug_report_update', s.staff_id, json(p));
    return { ok: true, message: 'Saved.' };
  },

  'approval.decide': async (s, raw) => {
    const p = approvalItem.extend({ approve: z.boolean(), reason: z.string().max(1000).optional().nullable() }).parse(raw);
    const r = await decideOne(s, p.business, p.id, p.approve, reasonOf(p.approve, p.reason));
    return r.ok ? ok(r, p.approve ? 'Approved.' : 'Declined.') : { ok: false, message: r.message ?? 'That did not go through.' };
  },
  'approval.bulk': async (s, raw) => {
    const p = z.object({ items: z.array(approvalItem).min(1).max(100), approve: z.boolean(), reason: z.string().max(1000).optional().nullable() }).parse(raw);
    const res = await decideMany(s, p.items, p.approve, reasonOf(p.approve, p.reason));
    const done = res.filter((r) => r.ok).length;
    return ok({ results: res, done, failed: res.length - done });
  },
  'push.device': async (s, raw) => {
    const p = z.object({ token: z.string().min(20).max(4096), platform: z.enum(['ios', 'android', 'web']) }).parse(raw);
    await call('push_device_save', s.staff_id, p.token, p.platform);
    return ok();
  },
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
    const p = z.object({ staff: uuid, business: slug, role: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/), functions: z.array(z.string().max(40)).max(20).optional() })
      .parse(picked(raw));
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
  // 0057 (REQ-150): the owner corrects a wrong number, with the reason; the person gets an email
  'staff.phone': async (s, raw) => {
    const p = z.object({ staff: uuid, phone: z.string().trim().max(30), reason: z.string().trim().max(200) }).parse(raw);
    await call('staff_phone_set', s.staff_id, p.staff, p.phone, p.reason);
    return ok(null, 'Saved. They get an email about it.');
  },
  'staff.reset2fa': async (s, raw) => {
    const p = z.object({ staff: uuid }).parse(raw);
    const r = await call<{ email: string; push: StaffPayload[] }>('second_factor_reset', s.staff_id, p.staff);
    await pushRevoke(r.push.map((x) => x.business), { staff_id: p.staff });
    console.info(`[hub] second factor reset for staff ${p.staff}; notice to send to their email`);
    return ok(null, `Reset. ${r.email} sets up a new authenticator at next sign-in.`);
  },
  // onboarding: agreement first, then the academy, then the group links and the member tag (0014); the database holds the order
  'onboarding.sign': async (s, raw) => {
    const p = z.object({ name: text(120), version: text(20) }).parse(raw);
    await call('agreement_sign', s.staff_id, p.name, p.version);
    return ok(null, 'Signed. The academy is open.');
  },
  'onboarding.academy': async (s, raw) => {
    const p = z.object({ done: z.boolean() }).parse(raw);
    await call('academy_progress', s.staff_id, p.done);
    return ok(null, p.done ? 'Academy done.' : 'Started.');
  },
  'onboarding.joined': async (s) => { await call('whatsapp_joined', s.staff_id); return ok(null, 'Thank you. An admin will tag you as a member.'); },
  'onboarding.tag': async (s, raw) => {
    const p = z.object({ staff: uuid }).parse(raw);
    await call('whatsapp_tag', s.staff_id, p.staff);
    return ok(null, 'Tagged.');
  },
  'onboarding.kind': async (s, raw) => {
    const p = z.object({ staff: uuid, kind: z.enum(['employee', 'contractor']) }).parse(raw);
    await call('onboarding_kind_set', s.staff_id, p.staff, p.kind);
    return ok(null, 'Saved.');
  },
  'onboarding.links': async (s, raw) => {
    const p = z.object({ team: z.string().trim().max(120), sales: z.string().trim().max(120) }).parse(raw);
    await call('onboarding_links_save', s.staff_id, p.team, p.sales);
    return ok(null, 'Saved.');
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
  'customer.switch': async (s, raw) => {
    const p = z.object({ business: slug.optional(), on: z.boolean() }).parse(raw);
    await call('customer_switch', s.staff_id, p.business ?? null, p.on);
    return ok();
  },
  // 0045: a change on a pay page is ours; the causes the owner read go along, so a newer finding is never accepted unseen
  'payment.accept': async (s, raw) => {
    const p = z.object({ business: slug, path: z.string().max(200), causes: z.array(z.string().max(400)).min(1).max(12) }).parse(raw);
    await call('payment_page_accept', s.staff_id, p.business, p.path, arr(p.causes));
    return ok();
  },
  'card.save': async (s, raw) => {
    const p = z.object({ slug, name: text(80), mode: z.enum(['contract', 'bearer']), summary_url: z.string().max(200).optional(), key: z.string().trim().min(16).max(300).optional() }).parse(raw);
    if (!s.is_owner) return { ok: false, message: 'Only the owner can do this.' };
    if (p.mode === 'bearer' && p.summary_url && !/^https:\/\/[a-z0-9.-]+(:\d+)?\/[A-Za-z0-9/_.-]{1,120}$/.test(p.summary_url)) return { ok: false, message: 'The card address must be an https address.', fieldErrors: { summary_url: 'Use https.' } };
    const sealed = p.key ? seal(env.keyEnc(), p.key, `card-key:${p.slug}`) : null;
    await call('card_save', s.staff_id, p.slug, p.name, p.mode, p.mode === 'bearer' ? p.summary_url ?? '' : '', sealed);
    return ok();
  },
  'notify.save': async (s, raw) => {
    const p = z.object({ digest_morning: z.boolean().optional(), digest_eod: z.boolean().optional(), digest_weekly: z.boolean().optional() }).parse(raw);
    await call('notify_set', s.staff_id, json({ digest_morning: Boolean(p.digest_morning), digest_eod: Boolean(p.digest_eod), digest_weekly: Boolean(p.digest_weekly) }));
    return ok();
  },
  // 0040: a person's own details (REQ-112). The database checks each one; an empty field leaves what is there
  'details.save': async (s, raw) => {
    const p = z.object({ phone: z.string().max(40).optional().nullable(), home_address: z.string().max(300).optional().nullable(), pay_method: z.enum(['etransfer', 'wise']).optional().nullable(), pay_email: z.string().max(200).optional().nullable() }).parse(raw);
    await call('staff_details_save', s.staff_id, json(p));
    return ok();
  },
  // 0035: a month's goal, saved views, and signing out one of your own devices
  'goal.save': async (s, raw) => {
    const p = z.object({ business: slug, currency: z.string().regex(/^[A-Za-z]{3}$/), amount: z.coerce.number().min(0).max(1_000_000_000).optional() }).parse(raw);
    await call('goal_save', s.staff_id, p.business, p.currency, Math.round((p.amount ?? 0) * 100));
    return ok();
  },
  'view.save': async (s, raw) => {
    const p = z.object({ path: z.string().max(40), query: z.string().max(300), name: text(40) }).parse(raw);
    await call('view_save', s.staff_id, p.path, p.name, p.query);
    return ok();
  },
  'view.drop': async (s, raw) => {
    const p = z.object({ id: uuid }).parse(raw);
    await call('view_drop', s.staff_id, p.id);
    return ok();
  },
  'device.end': async (s, raw) => {
    const p = z.object({ session: uuid }).parse(raw);
    const r = await call<{ businesses: string[] }>('my_session_end', s.staff_id, p.session);
    await pushRevoke(r.businesses, { sid: p.session });
    return ok();
  },
  'business.key': async (s, raw) => {
    const p = z.object({ business: slug, direction: z.enum(['hub_to_biz', 'biz_to_hub']) }).parse(raw);
    if (!s.is_owner) return { ok: false, message: 'Only the owner can do this.' };
    const k = await newServiceKey(s.staff_id, p.business, p.direction);
    return ok(null, `Key ${k.keyId}: ${k.secret} (shown once; put it in the business's env file; the previous key keeps working for 24 hours)`);
  },

  // hiring
  'hire.role.save': async (s, raw) => {
    const lines = z.string().max(2000).optional().transform((v) => (v ?? '').split(/\n/).map((x) => x.trim()).filter(Boolean));
    const codes = z.string().max(400).optional().transform((v) => (v ?? '').split(/[\s,]+/).map((x) => x.trim()).filter(Boolean));
    const p = z.object({ slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,60}$/, 'Lower-case letters, numbers and hyphens.'), business: slug, grant_role: z.string().min(1).max(31), title: text(80), summary: z.string().trim().min(20).max(300),
      duties: lines, requirements: lines, work_mode: z.enum(['remote', 'in_person', 'hybrid', 'remote_or_in_person']).default('remote'), employment: z.string().max(40).optional(), hours: z.string().max(120).optional(),
      schedule: z.string().max(120).optional(), pay: z.string().max(160).optional(), applicant_countries: codes, brands: codes, sort: z.coerce.number().int().min(0).max(999).optional() }).parse(picked(raw, 'grant_role'));
    return ok(await call('hire_role_save', s.staff_id, json(p)));
  },
  // 0019 (REQ-067): the role agents
  'agent.ask': async (s, raw) => {
    const p = z.object({ role: z.enum(['line', 'leads', 'admin']), title: text(200), detail: z.string().max(4000).optional() }).parse(raw);
    return ok(await call('agent_ask', s.staff_id, p.role, p.title, p.detail ?? null), 'Sent to the agent.');
  },
  'agent.set': async (s, raw) => {
    const p = z.object({ role: z.enum(['line', 'leads', 'admin']), agent: uuid.optional().or(z.literal('')), enabled: z.boolean().optional(), note: z.string().max(2000).optional(), max: z.coerce.number().int().min(1).max(120).optional() }).parse(raw);
    await call('agent_set_role', s.staff_id, p.role, p.agent || null, p.enabled ?? false, p.note ?? null, p.max ?? 12);
    return ok();
  },
  'agent.key': async (s, raw) => {
    const p = z.object({ role: z.enum(['line', 'leads', 'admin']) }).parse(raw);
    const key = await call<string>('agent_key_make', s.staff_id, p.role);
    return ok(undefined, `New key (shown once, paste it into agent.env on the office PC): ${key}`);
  },
  'agent.cancel': async (s, raw) => {
    const p = z.object({ id: uuid, retry: z.boolean().optional() }).parse(raw);
    await call('agent_cancel', s.staff_id, p.id, p.retry ?? false);
    return ok();
  },
  'hire.role.status': async (s, raw) => {
    const p = z.object({ id: uuid, status: z.enum(['open', 'paused', 'filled']) }).parse(raw);
    await call('hire_role_status', s.staff_id, p.id, p.status);
    return ok();
  },
  'hire.add': async (s, raw) => {
    const p = z.object({ business: slug, role: z.string().max(31), name: text(120), email: z.string().email().max(200), phone: z.string().regex(/^\+[1-9]\d{6,14}$/).optional().or(z.literal('')).nullable(), source: z.string().max(60).optional().nullable() }).parse(picked(raw));
    return ok(await call('hire_add', s.staff_id, p.business, p.role, p.name, p.email, p.phone || null, p.source ?? null));
  },
  'hire.move': async (s, raw) => {
    const p = z.object({ id: uuid, stage: z.enum(['applied', 'screen', 'interview', 'offer', 'declined', 'withdrawn']).optional().nullable(), note: z.string().max(2000).optional().nullable(),
      score: z.coerce.number().int().min(0).max(100).optional().nullable(), next_step: z.string().max(200).optional().nullable(), next_at: z.string().datetime({ offset: true }).optional().nullable() }).parse(raw);
    await call('hire_move', s.staff_id, p.id, p.stage ?? null, p.note ?? null, p.score ?? null, p.next_step ?? null, p.next_at ?? null);
    return ok();
  },
  'hire.noshow': async (s, raw) => {
    const p = z.object({ id: uuid }).parse(raw);
    await call('hire_no_show', s.staff_id, p.id, calls().provider !== 'off');
    return ok(null, 'Closed. They get an email about it.');
  },
  'hire.refer': async (s, raw) => {
    const p = z.object({ id: uuid }).parse(raw);
    await call('hire_refer', s.staff_id, p.id);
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
  // 0060 (REQ-114): the Almash login of one address, on every brand at once; the database checks who may
  'person.login': async (s, raw) => {
    const p = z.object({ person: uuid, email: z.string().email().max(200), stop: z.boolean(), reason: z.string().trim().min(3).max(500) }).parse(raw);
    await call('person_login_set', s.staff_id, p.person, p.email, p.stop, p.reason);
    return ok();
  },
  'person.merge': async (s, raw) => {
    const p = z.object({ from: uuid, into: uuid }).parse(raw);
    await call('person_merge', s.staff_id, p.from, p.into);
    return ok();
  },

  // the shared phone line (0007, inventory 10b): the business is a tag on notes, never on a call or thread
  'call.note': async (s, raw) => {
    const p = z.object({ thread: uuid, event: uuid.optional().nullable(), business: slug.optional().nullable(), text: text(4000) }).parse(raw);
    return ok(await call('comms_note_add', s.staff_id, p.thread, p.event ?? null, p.business ?? null, p.text));
  },
  // 0057: what came of the call, in one save: the note, and one To do when there is a next step or a call-back time
  'call.follow': async (s, raw) => {
    const p = z.object({ thread: uuid, event: uuid.optional().nullable(), business: slug.optional().nullable(), text: z.string().trim().max(NOTE_MAX).optional().nullable(), result: z.string().max(30).optional().nullable(),
      next_step: z.string().trim().max(200).optional().nullable(), callback_at: z.string().datetime({ offset: true }).optional().nullable() }).parse(raw);
    return ok(await call('call_follow_up', s.staff_id, json(p)));
  },
  'note.tag': async (s, raw) => {
    const p = z.object({ note: z.coerce.number().int().positive(), business: slug.optional().nullable() }).parse(raw);
    await call('comms_note_tag', s.staff_id, p.note, p.business ?? null);
    return ok();
  },
  'script.save': async (s, raw) => {
    // one situation per line, "Title: step; step"; one question per line, "Question | Answer"
    const p = z.object({ business: slug, situations: z.string().max(20000).optional().nullable(), faq: z.string().max(60000).optional().nullable() }).parse(raw);
    const r = readScripts(p.situations, p.faq);
    if ('errors' in r) return { ok: false, message: 'Check the highlighted fields.', fieldErrors: r.errors };
    await call('business_script_save', s.staff_id, p.business, json(r.scripts));
    return ok();
  },
  // 0018: file an unknown caller under a business, name the contact, reply from the thread, connect Quo
  'phone.file': async (s, raw) => {
    const p = z.object({ thread: uuid, business: slug, on: z.boolean().default(true) }).parse(raw);
    await call('comms_assign', s.staff_id, p.thread, p.business, p.on);
    return ok(null, p.on ? 'Filed.' : 'Removed.');
  },
  'phone.name': async (s, raw) => {
    const p = z.object({ thread: uuid, name: z.string().trim().max(120).optional().nullable() }).parse(raw);
    await call('comms_contact_name', s.staff_id, p.thread, p.name || null);
    return ok(null, 'Saved. Quo gets the new name within a minute.');
  },
  'phone.reply': async (s, raw) => {
    // signed with the staff member's first name and, when a business is picked, that business's name (its own branding)
    const p = z.object({ thread: uuid, key: z.string().min(8).max(128), text: text(1200), business: slug.optional().nullable().or(z.literal('')), by: z.literal('whatsapp').optional() }).parse(raw);
    const signer = (s.name.trim().split(/\s+/)[0] ?? s.name).slice(0, 40);
    let brand: string | null = null;
    if (p.business) {
      const me = await call<{ businesses: Array<{ slug: string; name: string }> }>('portal_me', s.staff_id);
      brand = me.businesses.find((b) => b.slug === p.business)?.name ?? null;
    }
    const content = composeText(p.text, signer, 'transactional', brand);
    const d = await call<{ send: boolean; id: string; from?: string; to?: string; status: string }>('comms_reply_request', s.staff_id, p.thread, p.key,
      json({ body: content, signed_by: signer, business: p.business || null, by: p.by ?? null }));
    if (!d.send) return d.status === 'failed' ? { ok: false, message: 'That text was not sent. Write it again to send it.' } : ok(null, 'Already sent.');
    const sent = await sendOut({ id: d.id, from: d.from!, to: d.to!, body: content });
    return sent.ok ? ok(null, p.by === 'whatsapp' && sent.channel === 'text' ? 'Sent as a text: WhatsApp did not take it.' : 'Sent.') : { ok: false, message: sent.error };
  },
  // 0037: the two switches for missed calls (the owner), and the numbers that never get an automatic text (anyone on the line)
  'missed.set': async (s, raw) => {
    const p = z.object({ what: z.enum(['alerts', 'texts']), on: z.boolean() }).parse(raw);
    await call('missed_call_set', s.staff_id, p.what, p.on);
    return ok();
  },
  'phone.no_auto': async (s, raw) => {
    const p = z.object({ thread: uuid.optional(), number: z.string().max(40).optional(), reason: z.enum(['supplier', 'staff', 'blocked', 'other']).optional(), on: z.boolean() }).parse(raw);
    const number = p.number ? quoE164(p.number) : null;
    if (!p.thread && !number) return { ok: false, message: 'That phone number is not valid.', fieldErrors: { number: 'Type the number with its area code.' } };
    await call('phone_no_auto_set', s.staff_id, p.thread ?? null, number, p.reason ?? null, p.on);
    return ok();
  },
  'quo.connect': async (s) => {
    if (!s.is_owner) return { ok: false, message: 'Only the owner can do this.' };
    const r = await connectQuo(s.staff_id);
    return r.ok ? ok(null, r.action === 'kept' ? 'Quo is connected.' : `Quo is connected (webhook ${r.action}).`) : { ok: false, message: r.message };
  },
  'quo.key': async (s, raw) => {
    if (!s.is_owner) return { ok: false, message: 'Only the owner can do this.' };
    const p = z.object({ key: z.string().trim().min(16, 'That is too short for a key. Copy it again from Quo.').max(300).regex(/^[\x21-\x7e]+$/, 'A key has no spaces or accents. Copy it again from Quo.') }).parse(raw);
    const r = await saveQuoKey(s.staff_id, p.key);
    return r.ok ? ok(null, r.message) : { ok: false, message: r.message };
  },
  'quo.key_remove': async (s) => {
    if (!s.is_owner) return { ok: false, message: 'Only the owner can do this.' };
    await removeQuoKey(s.staff_id);
    return ok();
  },
  // 0067: WhatsApp on the shared line (the owner). On needs the keys on the server; the database wants the number
  'whatsapp.set': async (s, raw) => {
    const name = z.string().trim().max(100).optional();
    const p = z.object({ on: z.boolean(), number: z.string().regex(/^\+[1-9]\d{6,14}$/).optional().or(z.literal('')), staff_template: name, open_template: name }).parse(raw);
    if (p.on && !whatsappKeys()) return { ok: false, message: 'The WhatsApp keys are not on the server yet, so it stays off.' };
    await call('whatsapp_set', s.staff_id, json(p));
    return ok();
  },
  'line.save': async (s, raw) => {
    const p = z.object({ id: z.string().regex(/^[a-z0-9-]{3,40}$/), e164: z.string().regex(/^\+[1-9]\d{6,14}$/), label: text(80) }).parse(raw);
    await call('comms_line_save', s.staff_id, p.id, p.e164, p.label);
    return ok();
  },

  // the weekly staff meeting (0017): an Admin's schedule, skips and deck; anyone's own birthday
  'meeting.save': async (s, raw) => {
    const p = z.object({ on: z.boolean().optional(), dow: z.coerce.number().int().min(1).max(7).optional(), at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      minutes: z.coerce.number().int().min(15).max(120).optional(), title: z.string().trim().min(3).max(80).optional(), calls: z.enum(['in_site', 'link']).optional(),
      fallback_url: z.string().url().max(300).optional().or(z.literal('')) }).parse(raw);
    await call('meeting_save', s.staff_id, json(p));
    return ok(null, 'Saved. Everyone\'s calendar invite is updated.');
  },
  'meeting.skip': async (s, raw) => {
    const p = z.object({ at: z.string().datetime({ offset: true }), reason: z.string().trim().min(3).max(200).optional().nullable() }).parse(raw);
    await call('meeting_cancel', s.staff_id, p.at, p.reason ?? null);
    return ok(null, p.reason ? 'Skipped. The invites now leave that day out.' : 'Back on the calendar.');
  },
  'meeting.deck': async (s, raw) => {
    const p = z.discriminatedUnion('op', [
      z.object({ op: z.literal('update'), title: text(120), summary: text(400), business: slug.optional().or(z.literal('')) }),
      z.object({ op: z.literal('incident'), pick: z.string().max(120).optional().nullable(), note: z.string().max(300).optional().nullable() }),
      z.object({ op: z.literal('rebuild') })]).parse(raw);
    await call('meeting_deck_edit', s.staff_id, json(p));
    return ok(null, 'The deck is rebuilt.');
  },
  'birthday.save': async (s, raw) => {
    const p = z.object({ month: z.coerce.number().int().min(1).max(12).optional().nullable(), day: z.coerce.number().int().min(1).max(31).optional().nullable() }).parse(raw);
    await call('staff_birthday_set', s.staff_id, p.month ?? null, p.day ?? null);
    return ok(null, p.month ? 'Saved. The team sees the day on the meeting slide, never the year.' : 'Removed.');
  },

  // 0030 (REQ-047): each business's listings and links, its promo calendar and its growth operator
  'growth.target': async (s, raw) => {
    const https = z.string().trim().max(500).regex(/^https:\/\/\S+$/, 'Start with https://').optional();
    const p = z.union([
      z.object({ id: uuid, outcome: z.enum(['live', 'not_live', 'needs_owner', 'declined']), live_url: https, note: z.string().max(500).optional() }),
      z.object({ business: slug, name: text(120), kind: z.enum(['profile', 'directory', 'backlink']), url: https, steps: z.string().trim().min(10).max(1000), needs_owner: z.boolean().optional() })]).parse(raw);
    return ok(await call('growth_target_save', s.staff_id, json(p)));
  },
  'growth.promo': async (s, raw) => {
    const day = z.string().date();
    const p = z.union([
      z.object({ id: uuid, do: z.literal('plan'), offer: z.string().trim().min(3).max(300), starts_on: day, ends_on: day, channels: z.string().max(300).optional() }),
      z.object({ id: uuid, do: z.enum(['approve', 'start', 'skip', 'reopen']) }),
      z.object({ business: slug, name: z.string().trim().min(2).max(80), on_date: day })]).parse(raw);
    return ok(await call('growth_promo_save', s.staff_id, json(p)));
  },
  // 0041: a ready post was published, skipped or put back; the words are ours, so the name comes from the code
  'growth.post': async (s, raw) => {
    const p = z.object({ business: slug, code: z.string().max(60), url: z.string().trim().max(500).regex(/^https:\/\/\S+$/, 'Start with https://').optional(), skip: z.literal(true).optional(), undo: z.literal(true).optional() }).parse(raw);
    const post = GROWTH_POSTS.find((x) => x.business === p.business && x.code === p.code);
    if (!post) return { ok: false, message: 'That post is not on the list any more. Reload the page.' };
    await call('growth_post_save', s.staff_id, json({ ...p, name: `${post.question} (${post.kind})`, links: post.body.includes('{site}') }));
    return ok();
  },
  // 0051: which of the ten fixed questions named the business this week
  'growth.found': async (s, raw) => {
    const p = z.object({ business: slug, engine: z.enum(['chatgpt', 'gemini', 'claude']), day: z.string().date(), named: z.string().trim().regex(/^(\d{1,2}(\s*,\s*\d{1,2})*)?$/, 'Numbers from 1 to 10, with commas.').optional() }).parse(raw);
    if (!FOUND_QUESTIONS[p.business]) throw new z.ZodError([{ code: 'custom', path: ['business'], message: 'This business has no fixed questions yet.', input: p.business }]);
    await call('found_answers_save', s.staff_id, p.engine, p.day, json({ [p.business]: (p.named || '').split(',').filter((x) => x.trim()).map(Number) }));
    return ok();
  },
  'growth.operator': async (s, raw) => {
    const p = z.object({ business: slug, staff: uuid, on: z.boolean() }).parse(raw);
    await call('growth_operator_set', s.staff_id, p.business, p.staff, p.on);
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
      for (const i of e.issues) fieldErrors[String(i.path[0] ?? 'form')] = plainIssue(i.code, i.message);
      return { ok: false, message: 'Check the highlighted fields.', fieldErrors };
    }
    return { ok: false, message: dbMessage(e) };
  }
}

export const ACTION_NAMES = Object.keys(H);
