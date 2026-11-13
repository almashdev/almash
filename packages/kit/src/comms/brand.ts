// Brands on the shared line. Every Almash business except CarmaCars answers on ONE phone number, so a call or text says
// nothing by itself about which business it is for. The brand is a first-class field on calls, messages, leads and notes,
// and it is resolved here, in this order (the first that answers wins):
//   1. the caller's own choice on this call (the menu digit, or "which company?" answered)    how: 'menu'
//   2. a tracked source: the caller clicked call or text on a brand's site/ad in the last 30 minutes   how: 'source'
//   3. history: the brand of their most recent conversation, lead or order with us            how: 'history'
//   4. staff choice in the pop-up (stored, so the next call resolves by history)             how: 'staff'
//   otherwise unknown: the neutral greeting is read and staff pick the brand in one tap.
// More than one brand in the last 90 days sets `ambiguous`: the pop-up shows the others as one-tap switches.

export interface Brand {
  id: string;                 // slug, e.g. 'zillions'
  name: string;               // "Zillions Cleaning"
  menuDigit?: string;         // the digit that picks this brand in the call menu
  /** Greeting by kind of caller; {staff} {caller} {brand} are filled in. 'unknown' is required. */
  greetings: Record<string, string> & { unknown: string };
  /** Appended to every text sent for this brand. */
  signature: string;
  /** Added to marketing texts and emails: how to stop messages from THIS brand. */
  optOutLine: string;
  /** Business hours text used in missed-call follow-ups. */
  hoursLine?: string;
}
export interface HistoryItem { brand: string; at: number; kind: 'message' | 'call' | 'lead' | 'order' }
export interface Resolution { brand: string | null; how: 'menu' | 'source' | 'history' | 'staff' | 'none'; ambiguous: boolean; others: string[] }

export const SOURCE_WINDOW_MS = 30 * 60_000;
export const HISTORY_WINDOW_MS = 90 * 86_400_000;

export function brandByDigit(brands: readonly Brand[], digit: string | null | undefined): Brand | null {
  return digit ? brands.find((b) => b.menuDigit === digit.trim()) ?? null : null;
}
/** The words the menu reads out, from the brand list: "For Zillions Cleaning press 1. For ..." */
export const menuPrompt = (brands: readonly Brand[]): string => brands.filter((b) => b.menuDigit).map((b) => `For ${b.name}, press ${b.menuDigit}.`).join(' ');

export function resolveBrand(i: { brands: readonly Brand[]; menuDigit?: string | null; source?: { brand: string; at: number } | null; history?: readonly HistoryItem[]; staffChoice?: string | null; now?: number }): Resolution {
  const now = i.now ?? Date.now();
  const known = new Set(i.brands.map((b) => b.id));
  const recent = [...(i.history ?? [])].filter((h) => known.has(h.brand) && now - h.at <= HISTORY_WINDOW_MS).sort((a, b) => b.at - a.at);
  const others = (except: string) => [...new Set(recent.map((h) => h.brand))].filter((b) => b !== except);
  const menu = brandByDigit(i.brands, i.menuDigit);
  if (menu) return { brand: menu.id, how: 'menu', ambiguous: false, others: others(menu.id) };
  if (i.source && known.has(i.source.brand) && now - i.source.at >= 0 && now - i.source.at <= SOURCE_WINDOW_MS) return { brand: i.source.brand, how: 'source', ambiguous: false, others: others(i.source.brand) };
  if (recent[0]) { const o = others(recent[0].brand); return { brand: recent[0].brand, how: 'history', ambiguous: o.length > 0, others: o }; }
  if (i.staffChoice && known.has(i.staffChoice)) return { brand: i.staffChoice, how: 'staff', ambiguous: false, others: [] };
  return { brand: null, how: 'none', ambiguous: false, others: [] };
}

export const brandOf = (brands: readonly Brand[], id: string | null | undefined): Brand | null => brands.find((b) => b.id === id) ?? null;

/** The greeting to read, from the resolved brand's own words. An unknown brand gets the neutral line the business sets. */
export function greeting(brand: Brand | null, kind: string, v: { staff: string; caller?: string | null }, neutral: string): string {
  const raw = brand ? brand.greetings[kind] ?? brand.greetings.unknown : neutral;
  const filled = raw.replace(/\{staff\}/g, v.staff).replace(/\{brand\}/g, brand?.name ?? '').replace(/\{caller\}/g, v.caller ?? '');
  return filled.replace(/\{[a-z_]+\}/g, '').replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}
