// Built-in functions that phones of 2021 and older lack and the sites' scripts call. Load it first, in
// src/instrumentation-client.ts: `import '@almash/kit/client-error/old-browsers';`. A current browser changes nothing.
const add = (on: object, name: string, value: unknown) => {
  if (!(name in on)) Object.defineProperty(on, name, { value, writable: true, configurable: true });
};
function at(this: ArrayLike<unknown>, n: number) { const i = Math.trunc(n) || 0; return this[i < 0 ? this.length + i : i]; }

add(Array.prototype, 'at', at);
add(String.prototype, 'at', at);
add(Object, 'hasOwn', (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k));
add(String.prototype, 'replaceAll', function replaceAll(this: string, find: string | RegExp, by: string | ((m: string) => string)) {
  if (find instanceof RegExp) return this.replace(find, by as string);
  return this.split(find).join(typeof by === 'function' ? by(find) : by);
});
if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
  add(crypto, 'randomUUID', () => {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6]! & 0x0f) | 0x40; b[8] = (b[8]! & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  });
}
// Chrome before 85 and Safari before 14 refuse whole dollars ({ style: 'currency', maximumFractionDigits: 0 }) unless the minimum is given too
try { new Intl.NumberFormat('en', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }); } catch {
  const whole = (o?: Intl.NumberFormatOptions) => (o?.style !== 'currency' || o.maximumFractionDigits === undefined || o.minimumFractionDigits !== undefined ? o : { ...o, minimumFractionDigits: Math.min(o.maximumFractionDigits, 2) });
  const Real = Intl.NumberFormat;
  Intl.NumberFormat = new Proxy(Real, {
    construct: (_t, [l, o]) => new Real(l, whole(o)),
    apply: (_t, _self, [l, o]) => new Real(l, whole(o))
  });
  Number.prototype.toLocaleString = function toLocaleString(this: number, l?: Intl.LocalesArgument, o?: Intl.NumberFormatOptions) { return new Real(l as string, whole(o)).format(Number(this)); };
}
export {};
