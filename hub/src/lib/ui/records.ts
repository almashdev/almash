// Which reads of a business's door (the bridge catalogue) show a list, and which show one record of it. A record read needs
// the record's id, so Business admin never lists it: a row of its list opens it. Every business passes it as `id`.
// scripts/hub-coverage.mjs uses the same rules, so the coverage document says what the console does.
export interface Read { call: string; name: string }

// a list whose record has a name of its own
const RECORD: Record<string, string[]> = { inbox: ['thread'], threads: ['thread'], fulfilment: ['fulfilment_job'], disputes: ['dispute_pack', 'dispute_kit'] };
// parts of one record, or an answer to a question (two dates, a price): nothing to show without it, and no list row opens them
const PART = /^(order_document|order_invoice|shop_referrals|job_subs|quote_for_request|lead_(call|call_target|extras|person)|account_risk|availability|claim_kit|charge_kit|fee_preview|request_more|feeds|file|stay|listing_review|proposal_editor|guide_rewrite_get|intake_test_get|bulk_get|seller_view|investment_agreement_fields)$/;
const one = (s: string) => s.replace(/ies$/, 'y').replace(/s$/, '');

/** The read that shows one row of the list `name`, when this business offers it. */
export function recordRead<T extends Read>(reads: T[], name: string): T | undefined {
  const names = [...(name.endsWith('_list') ? [`${one(name.slice(0, -5))}_get`] : one(name) !== name ? [one(name)] : []), ...(RECORD[name] ?? [])];
  return names.map((n) => reads.find((r) => r.name === n && r.call.endsWith('_read'))).find(Boolean);
}

/** The reads that open by themselves: what Business admin lists. */
export function listReads<T extends Read>(catalog: T[]): T[] {
  const reads = catalog.filter((r) => r.call.endsWith('_read'));
  const records = new Set(reads.map((r) => recordRead(reads, r.name)).filter(Boolean));
  return reads.filter((r) => !records.has(r) && !PART.test(r.name));
}
