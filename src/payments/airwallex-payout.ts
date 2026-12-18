// Payouts through Airwallex (kit 0.15.0, ported from CarmaCars REQ-793). The SQL is sql/airwallex-payout.sql.tmpl: the database
// decides whether a payout may go (approved by an Admin, bank account verified and unchanged, switch on, five tries at most,
// the payment behind it not refunded or disputed); this only talks to Airwallex and records the answers. A retry uses the
// payout's own request id, so Airwallex never makes a second transfer. API facts (docs read Dec 6 2026):
//   - POST /api/v1/beneficiaries/create: Canada, Local EFT: account_currency CAD, account_number 7 to 21 digits,
//     routing institution_number (3 digits) and transit_number (5 digits), bank_country_code CA, local_clearing_system EFT.
//   - POST /api/v1/transfers/create {request_id, beneficiary_id, transfer_amount (dollars), transfer_currency, source_currency,
//     transfer_method LOCAL, reason, reference}: a request_id used in the last 7 days is refused as a duplicate.
//   - GET /api/v1/transfers/{id}; GET /api/v1/transfers?request_id= (what a request made, when its answer was lost).
//   - Statuses: IN_APPROVAL, APPROVAL_RECALLED, APPROVAL_REJECTED, APPROVAL_BLOCKED, SCHEDULED, OVERDUE, PROCESSING, SENT, PAID
//     (can still turn FAILED), FAILED, CANCELLED.
import { airwallexHttp, type AirwallexCredentials } from './airwallex-api.ts';
import { queueManualPayouts, type PaymentsDb } from './flows.ts';

export interface AwxTransfer { id: string; request_id?: string; status: string; reference?: string; transfer_amount?: number | string; transfer_currency?: string; failure_reason?: string }

export interface AirwallexPayoutsApi {
  createBeneficiary(body: Record<string, unknown>): Promise<{ id: string }>;
  createTransfer(body: Record<string, unknown>): Promise<AwxTransfer>;
  transfer(id: string): Promise<AwxTransfer>;
  transferByRequest(requestId: string): Promise<AwxTransfer | null>;
}

export function airwallexPayoutsApi(c: AirwallexCredentials, f: typeof fetch = fetch, now: () => number = Date.now): AirwallexPayoutsApi {
  const { call } = airwallexHttp(c, f, now);
  return {
    createBeneficiary: (body) => call('POST', '/api/v1/beneficiaries/create', body),
    createTransfer: (body) => call('POST', '/api/v1/transfers/create', body),
    transfer: (id) => call('GET', `/api/v1/transfers/${encodeURIComponent(id)}`),
    async transferByRequest(requestId) {
      const b = (await call<{ items?: AwxTransfer[] }>('GET', '/api/v1/transfers', undefined, { request_id: requestId })) ?? {};
      return (Array.isArray(b.items) ? b.items : []).find((t) => t.request_id === requestId) ?? null;
    }
  };
}

/** A pretend Airwallex for local work and tests: a transfer is PROCESSING when made and PAID the next time it is read. An
 *  account number ending 0000 is refused when the beneficiary is made, 1111 fails after it is sent. */
export function fakePayoutsApi(): AirwallexPayoutsApi & { transfers: Map<string, AwxTransfer & { reads: number; beneficiary_id: string }> } {
  const transfers = new Map<string, AwxTransfer & { reads: number; beneficiary_id: string }>();
  const accounts = new Map<string, string>();
  let n = 0;
  return {
    transfers,
    async createBeneficiary(body) {
      const acct = String(((body.beneficiary as Record<string, unknown>)?.bank_details as Record<string, unknown>)?.account_number ?? '');
      if (acct.endsWith('0000')) throw Object.assign(new Error('account_number is invalid'), { status: 400, code: 'validation_failed' });
      const id = `ben_fake_${++n}`;
      accounts.set(id, acct);
      return { id };
    },
    async createTransfer(body) {
      const rid = String(body.request_id);
      if ([...transfers.values()].some((t) => t.request_id === rid)) throw Object.assign(new Error('request_id_duplicate'), { status: 400, code: 'request_id_duplicate' });
      const t = { id: `tr_fake_${++n}`, request_id: rid, status: 'PROCESSING', reference: String(body.reference), transfer_amount: Number(body.transfer_amount), transfer_currency: 'CAD', reads: 0, beneficiary_id: String(body.beneficiary_id) };
      transfers.set(t.id, t);
      return { ...t };
    },
    async transfer(id) {
      const t = transfers.get(id);
      if (!t) throw Object.assign(new Error('not found'), { status: 404 });
      t.reads += 1;
      if (t.status === 'PROCESSING') t.status = (accounts.get(t.beneficiary_id) ?? '').endsWith('1111') ? 'FAILED' : 'PAID';
      return { ...t };
    },
    async transferByRequest(rid) { const t = [...transfers.values()].find((x) => x.request_id === rid); return t ? { ...t } : null; }
  };
}

export interface PayoutBankFacts { id: string; account_holder: string; institution_no: string; transit_no: string; account_no: string; account_last4: string; beneficiary_id: string | null }
export interface PayoutClaim { ok: true; payout_id: string; request_id: string; recover: boolean; amount_cents: number; currency: string; reference: string; party_id: string; bank: PayoutBankFacts }
export type ClaimAnswer = PayoutClaim | { ok: false; reason: string };

/** The beneficiary for one verified Canadian bank account (Local EFT). */
export function beneficiaryBody(c: PayoutClaim, accountNumber: string): Record<string, unknown> {
  const digits = accountNumber.replace(/\D/g, '');
  if (!/^\d{7,21}$/.test(digits)) throw new Error('The account number on file is not 7 to 21 digits');
  const parts = c.bank.account_holder.trim().split(/\s+/);
  return {
    beneficiary: {
      type: 'BANK_ACCOUNT', entity_type: 'PERSONAL', first_name: parts[0] ?? '', last_name: parts.slice(1).join(' ') || parts[0] || '',
      bank_details: {
        account_currency: 'CAD', account_name: c.bank.account_holder.trim(), account_number: digits, bank_country_code: 'CA', local_clearing_system: 'EFT',
        account_routing_type1: 'institution_number', account_routing_value1: c.bank.institution_no,
        account_routing_type2: 'transit_number', account_routing_value2: c.bank.transit_no
      }
    },
    nickname: `${c.bank.account_holder.trim()} ${c.bank.account_last4}`.slice(0, 100),
    transfer_methods: ['LOCAL']
  };
}

/** The transfer: CAD to CAD, local, in dollars; the request id is the payout's own (set once by the database). */
export function transferBody(c: PayoutClaim, beneficiaryId: string): Record<string, unknown> {
  if (!Number.isInteger(c.amount_cents) || c.amount_cents <= 0) throw new Error('No amount');
  return { request_id: c.request_id, beneficiary_id: beneficiaryId, transfer_amount: (c.amount_cents / 100).toFixed(2), transfer_currency: 'CAD',
    source_currency: 'CAD', transfer_method: 'LOCAL', reason: 'professional_business_services', reference: c.reference };
}

/** Final: the request itself is wrong (the payout fails). Not final: a lost connection, Airwallex down, the key refused, too
 *  many calls (another try on the next tick). A duplicate request id is never final: the transfer exists. */
export function refusalIsFinal(e: unknown): boolean {
  const status = Number((e as { status?: number })?.status ?? 0);
  if (String((e as { code?: string })?.code ?? '') === 'request_id_duplicate') return false;
  return status >= 400 && status < 500 && ![401, 403, 404, 408, 409, 429].includes(status);
}
const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e)).slice(0, 300);

export interface PayoutRunOptions {
  /** the brand's decryption of the stored account number (the brand holds the key) */
  decrypt: (stored: string) => Promise<string>;
}

/** One approved payout: claim, beneficiary (once per bank account), transfer, record. */
export async function sendAirwallexPayout(api: AirwallexPayoutsApi, db: PaymentsDb, id: string, o: PayoutRunOptions): Promise<string> {
  const result = (p: Record<string, unknown>) => db.rpc('payout_awx_result', { p_id: id, p });
  const c = await db.rpc<ClaimAnswer>('payout_awx_claim', { p_id: id });
  if (!c.ok) return `skipped: ${c.reason}`;
  // a try before this one may have made the transfer and lost the answer: ask Airwallex first
  // (a failed lookup stops here: never a second create while Airwallex may hold the first)
  if (c.recover) {
    let t: AwxTransfer | null;
    try { t = await api.transferByRequest(c.request_id); } catch (e) { await result({ error: `lookup by request id failed: ${errorText(e)}`, final: false }); return `lookup failed: ${errorText(e)}`; }
    if (t) { await result({ transfer_id: t.id, status: t.status }); return `recovered ${t.status}`; }
  }
  let ben = c.bank.beneficiary_id;
  try {
    if (!ben) {
      ben = (await api.createBeneficiary(beneficiaryBody(c, await o.decrypt(c.bank.account_no)))).id;
      await db.rpc('payout_awx_beneficiary', { p_id: id, p_beneficiary: ben });
    }
    const t = await api.createTransfer(transferBody(c, ben));
    await result({ transfer_id: t.id, status: t.status });
    return `sent ${t.status}`;
  } catch (e) {
    if ((e as { code?: string }).code === 'request_id_duplicate') {
      const t = await api.transferByRequest(c.request_id).catch(() => null);
      if (t) { await result({ transfer_id: t.id, status: t.status }); return `recovered ${t.status}`; }
      await result({ error: errorText(e), final: false });
      return `duplicate, not found yet: ${errorText(e)}`;
    }
    // final only on the first try: the database also refuses a final answer after it (a transfer may exist)
    await result({ error: errorText(e), final: refusalIsFinal(e) && !c.recover });
    return `refused: ${errorText(e)}`;
  }
}

/** The tick: read the status of sent transfers, then send the approved payouts. Run it every few minutes from the brand's tick
 *  (it replaces queueManualPayouts there; the manual To dos still come from queueManualPayouts for payees with no verified bank). */
export async function runAirwallexPayouts(api: AirwallexPayoutsApi | null, db: PaymentsDb, o: PayoutRunOptions): Promise<{ sent: string[]; checked: number; off?: string }> {
  const out = { sent: [] as string[], checked: 0 };
  if (!api) return { ...out, off: 'No Airwallex key' };
  const due = await db.rpc<{ on: boolean; send: string[]; check: Array<{ id: string; transfer_id: string }> }>('payout_awx_due');
  for (const c of due.check ?? []) {
    try { const t = await api.transfer(c.transfer_id); await db.rpc('payout_awx_result', { p_id: c.id, p: { status: t.status, error: t.failure_reason ?? null } }); out.checked += 1; } catch { /* next tick */ }
  }
  for (const id of due.send ?? []) {
    try { out.sent.push(`${id}: ${await sendAirwallexPayout(api, db, id, o)}`); } catch (e) { out.sent.push(`${id}: ${errorText(e)}`); }
  }
  return out;
}

/** The whole payouts step of a brand's tick (needs sql/airwallex-payout-guards.sql.tmpl): Airwallex first, then the manual
 *  To dos, always (a failing Airwallex run never stops the hand path). With no key the switch goes off, so approved payouts
 *  get their hand To do instead of waiting. */
export async function sendAirwallexPayoutsOrManual(api: AirwallexPayoutsApi | null, db: PaymentsDb, o: PayoutRunOptions): Promise<void> {
  try {
    if (api) await runAirwallexPayouts(api, db, o);
    else await db.rpc('payout_awx_no_key');
  } finally {
    await queueManualPayouts(db);
  }
}
