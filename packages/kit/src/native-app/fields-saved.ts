/** What a form shows after its saved values changed: a field nobody typed in takes the new value, a typed one stays. Pure, tested. */
export function followSaved<T extends Record<string, unknown>>(was: T, next: T, typed: T): T {
  return Object.fromEntries(Object.entries(next).map(([k, x]) => [k, k in was && typed[k] !== was[k] ? typed[k] : x])) as T;
}
