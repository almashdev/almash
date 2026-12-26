/** What a form shows after its saved values changed: a field nobody typed in takes the new value, a typed one stays. Pure, tested. */
export function followSaved(was, next, typed) {
    return Object.fromEntries(Object.entries(next).map(([k, x]) => [k, k in was && typed[k] !== was[k] ? typed[k] : x]));
}
