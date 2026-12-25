// Payouts through Airwallex (kit 0.15.0, ported from CarmaCars REQ-793). The SQL is sql/airwallex-payout.sql.tmpl: the database
// decides whether a payout may go (approved by an Admin, bank account verified and unchanged, switch on, five tries at most,
// the payment behind it not refunded or disputed); this only talks to Airwallex and records the answers. A retry uses the
// payout's own request id, so Airwallex never makes a second transfer. API facts (docs read Dec 6 2026):
//   - POST /api/v1/beneficiaries/create: Canada, Local EFT: account_currency CAD, account_number 7 to 21 digits,
//     routing institution_number (3 digits) and transit_number (5 digits), bank_country_code CA, local_clearing_system EFT.
//     Seen on the first real payouts of the reference platform (Dec 2026): bank_name and address.country_code are required, and
//     an older API version takes only one routing_number, so every payout call names the version it is written for.
//   - GET /api/v1/balances/current: one row per currency and account type; a payout leaves from the CAD cash row.
//   - POST /api/v1/transfers/create {request_id, beneficiary_id, transfer_amount (dollars), transfer_currency, source_currency,
//     transfer_method LOCAL, reason, reference}: a request_id used in the last 7 days is refused as a duplicate.
//   - GET /api/v1/transfers/{id}; GET /api/v1/transfers?request_id= (what a request made, when its answer was lost).
//   - Statuses: IN_APPROVAL, APPROVAL_RECALLED, APPROVAL_REJECTED, APPROVAL_BLOCKED, SCHEDULED, OVERDUE, PROCESSING, SENT, PAID
//     (can still turn FAILED), FAILED, CANCELLED.
import { airwallexHttp, type AirwallexCredentials } from './airwallex-api.ts';
import { queueManualPayouts, type PaymentsDb } from './flows.ts';

export interface AwxTransfer { id: string; request_id?: string; status: string; reference?: string; transfer_amount?: number | string; transfer_currency?: string; failure_reason?: string; failure?: { code?: string; message?: string } | null }
export interface AwxBalance { currency?: string; account_type?: string; available_amount?: number | string }

/** The version the payout calls are written for. Card calls keep the account's default. */
export const PAYOUTS_API_VERSION = '2026-08-21';

export interface AirwallexPayoutsApi {
  createBeneficiary(body: Record<string, unknown>): Promise<{ id: string }>;
  createTransfer(body: Record<string, unknown>): Promise<AwxTransfer>;
  transfer(id: string): Promise<AwxTransfer>;
  transferByRequest(requestId: string): Promise<AwxTransfer | null>;
  balances(): Promise<AwxBalance[]>;
}

export function airwallexPayoutsApi(c: AirwallexCredentials, f: typeof fetch = fetch, now: () => number = Date.now): AirwallexPayoutsApi {
  const { call } = airwallexHttp(c, f, now, PAYOUTS_API_VERSION);
  return {
    createBeneficiary: (body) => call('POST', '/api/v1/beneficiaries/create', body),
    createTransfer: (body) => call('POST', '/api/v1/transfers/create', body),
    transfer: (id) => call('GET', `/api/v1/transfers/${encodeURIComponent(id)}`),
    async transferByRequest(requestId) {
      const b = (await call<{ items?: AwxTransfer[] }>('GET', '/api/v1/transfers', undefined, { request_id: requestId })) ?? {};
      return (Array.isArray(b.items) ? b.items : []).find((t) => t.request_id === requestId) ?? null;
    },
    async balances() { const b = await call<unknown>('GET', '/api/v1/balances/current'); if (!Array.isArray(b)) throw new Error('Airwallex gave no balances'); return b as AwxBalance[]; }
  };
}

/** A pretend Airwallex for local work and tests: a transfer is PROCESSING when made and PAID the next time it is read. An
 *  account number ending 0000 is refused when the beneficiary is made, 1111 fails after it is sent. wallet: the CAD in it. */
export function fakePayoutsApi(wallet = 1_000_000): AirwallexPayoutsApi & { transfers: Map<string, AwxTransfer & { reads: number; beneficiary_id: string }> } {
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
    async transferByRequest(rid) { const t = [...transfers.values()].find((x) => x.request_id === rid); return t ? { ...t } : null; },
    async balances() { return [{ currency: 'CAD', account_type: 'cash', available_amount: wallet }]; }
  };
}

export interface PayoutBankFacts { id: string; account_holder: string; institution_no: string; transit_no: string; account_no: string; account_last4: string; beneficiary_id: string | null }
export interface PayoutClaim { ok: true; payout_id: string; request_id: string; recover: boolean; amount_cents: number; currency: string; reference: string; party_id: string; bank: PayoutBankFacts }
export type ClaimAnswer = PayoutClaim | { ok: false; reason: string };

// The bank's name from its institution number (Payments Canada). One that is not listed still gets a name, so no payout
// waits on this table.
const CA_BANKS: Record<string, string> = {
  '001': 'Bank of Montreal', '002': 'Bank of Nova Scotia', '003': 'Royal Bank of Canada', '004': 'Toronto-Dominion Bank',
  '006': 'National Bank of Canada', '010': 'Canadian Imperial Bank of Commerce', '016': 'HSBC Bank Canada', '030': 'Canadian Western Bank',
  '039': 'Laurentian Bank of Canada', '219': 'ATB Financial', '260': 'Citibank Canada', '320': "President's Choice Financial",
  '540': 'Manulife Bank of Canada', '612': 'Home Trust Company', '614': 'Tangerine Bank', '618': 'B2B Bank', '623': 'Equitable Bank',
  '815': 'Desjardins', '828': 'Central 1 Credit Union', '837': 'Meridian Credit Union'
};
export const caBankName = (institution: string): string => CA_BANKS[institution.trim()] ?? `Canadian financial institution ${institution.trim()}`;

/** A company by its legal ending ("Example Print Ltd."): Airwallex takes a company name, not a first and last name. */
export const isCompanyName = (name: string): boolean => /(^|[\s,])(inc|incorporated|ltd|limited|corp|corporation|llc|llp|lp|ltée|ltee|limitée|limitee|enr)\.?$/i.test(name.trim());

/** The beneficiary for one verified Canadian bank account (Local EFT). oneRoutingNumber: the same two numbers in the
 *  electronic form, a zero, the institution (3 digits), the transit (5 digits). */
export function beneficiaryBody(c: PayoutClaim, accountNumber: string, oneRoutingNumber = false): Record<string, unknown> {
  const digits = accountNumber.replace(/\D/g, '');
  if (!/^\d{7,21}$/.test(digits)) throw new Error('The account number on file is not 7 to 21 digits');
  if (!/^\d{3}$/.test(c.bank.institution_no) || !/^\d{5}$/.test(c.bank.transit_no)) throw new Error('The institution or transit number on file is not complete');
  const holder = c.bank.account_holder.trim();
  const parts = holder.split(/\s+/);
  const company = isCompanyName(holder);
  return {
    beneficiary: {
      type: 'BANK_ACCOUNT', entity_type: company ? 'COMPANY' : 'PERSONAL',
      ...(company ? { company_name: holder } : { first_name: parts[0] ?? '', last_name: parts.slice(1).join(' ') || parts[0] || '' }),
      address: { country_code: 'CA' },
      bank_details: {
        account_currency: 'CAD', account_name: holder, account_number: digits, bank_country_code: 'CA', local_clearing_system: 'EFT',
        bank_name: caBankName(c.bank.institution_no),
        ...(oneRoutingNumber ? { account_routing_type1: 'routing_number', account_routing_value1: `0${c.bank.institution_no}${c.bank.transit_no}` }
          : { account_routing_type1: 'institution_number', account_routing_value1: c.bank.institution_no, account_routing_type2: 'transit_number', account_routing_value2: c.bank.transit_no })
      }
    },
    nickname: `${holder} ${c.bank.account_last4}`.slice(0, 100),
    transfer_methods: ['LOCAL']
  };
}

/** The payee at Airwallex. When Airwallex refuses the two routing numbers and asks for one, nothing was made, so the same two
 *  go in that form. */
export async function createPayee(create: (body: Record<string, unknown>) => Promise<{ id: string }>, c: PayoutClaim, accountNumber: string): Promise<string> {
  const made = await create(beneficiaryBody(c, accountNumber)).catch((e) => {
    if (!refusalIsFinal(e) || !/routing_number/.test(errorText(e)) || !/account_routing_type1/.test(errorText(e))) throw e;
    return create(beneficiaryBody(c, accountNumber, true));
  });
  if (!made?.id) throw new Error('Airwallex made the payee but gave no id');
  return made.id;
}

/** The CAD cash row of the wallet (not a yield or credit row): what a payout leaves from. */
export const cadWallet = (rows: AwxBalance[]): AwxBalance | undefined =>
  rows.find((x) => String(x.currency).toUpperCase() === 'CAD' && (x.account_type ?? 'cash').toLowerCase() === 'cash');

/** The transfer: CAD to CAD, local, in dollars; the request id is the payout's own (set once by the database). */
export function transferBody(c: PayoutClaim, beneficiaryId: string): Record<string, unknown> {
  if (!Number.isInteger(c.amount_cents) || c.amount_cents <= 0) throw new Error('No amount');
  return { request_id: c.request_id, beneficiary_id: beneficiaryId, transfer_amount: (c.amount_cents / 100).toFixed(2), transfer_currency: 'CAD',
    source_currency: 'CAD', transfer_method: 'LOCAL', reason: 'professional_business_services', reference: c.reference };
}

/** The request id was used before: the transfer may exist (both words Airwallex uses for it). */
const isDuplicate = (e: unknown): boolean => ['request_id_duplicate', 'duplicate_request'].includes(String((e as { code?: string })?.code ?? ''));

/** Final: the request itself is wrong (the payout fails). Not final: a lost connection, Airwallex down, the key refused, too
 *  many calls (another try on the next tick). A duplicate request id is never final: the transfer exists. */
export function refusalIsFinal(e: unknown): boolean {
  const status = Number((e as { status?: number })?.status ?? 0);
  if (isDuplicate(e)) return false;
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
      ben = await createPayee((b) => api.createBeneficiary(b), c, await o.decrypt(c.bank.account_no));
      await db.rpc('payout_awx_beneficiary', { p_id: id, p_beneficiary: ben });
    }
    const t = await api.createTransfer(transferBody(c, ben));
    await result({ transfer_id: t.id, status: t.status });
    return `sent ${t.status}`;
  } catch (e) {
    if (isDuplicate(e)) {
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
    try { const t = await api.transfer(c.transfer_id); await db.rpc('payout_awx_result', { p_id: c.id, p: { status: t.status, error: t.failure?.message ?? t.failure?.code ?? t.failure_reason ?? null } }); out.checked += 1; } catch { /* next tick */ }
  }
  // never into an empty wallet: the database picks what fits, oldest approval first; the rest waits (still approved) and the
  // Admins get one To do. A wallet that cannot be read stops nothing: Airwallex refuses what it cannot pay.
  let send = due.send ?? [];
  // One that was read and has no CAD row has no CAD in it.
  const cad = send.length ? await api.balances().then((b) => cadWallet(b) ?? { available_amount: 0 }).catch(() => undefined) : undefined;
  const cents = send.length ? Math.floor(Number(cad?.available_amount ?? NaN) * 100 + 1e-6) : 0;
  if (Number.isFinite(cents)) send = (await db.rpc<{ send: string[] }>('payout_awx_fit', { p: { ids: send, available_cents: cents } })).send;
  for (const id of send) {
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
