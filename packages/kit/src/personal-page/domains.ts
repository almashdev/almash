import type { PaymentsDb } from '../payments/flows.ts';

// The tick's look at the own domains of personal pages (REQ-114): the TXT record _page-verify.<domain> holds the page's token.
export const verifyName = (domain: string): string => `_page-verify.${domain}`;
/** node:dns resolveTxt. A name with no record answers ENOTFOUND or ENODATA; any other failure says nothing about the domain. */
export type TxtLookup = (name: string) => Promise<string[][]>;
const GONE = new Set(['ENOTFOUND', 'ENODATA']);

export async function checkPageDomains(db: PaymentsDb, txt: TxtLookup): Promise<{ checked: number; verified: number }> {
  const due = await db.rpc<Array<{ id: string; domain: string; token: string }>>('page_domains_due');
  let verified = 0;
  for (const d of due) {
    let found: boolean | null;
    try { found = (await txt(verifyName(d.domain))).some((parts) => parts.join('').trim() === d.token); }
    catch (e) { found = GONE.has(String((e as { code?: unknown }).code)) ? false : null; }
    await db.rpc('page_domain_result', { p: { id: d.id, domain: d.domain, found } });
    if (found) verified++;
  }
  return { checked: due.length, verified };
}
