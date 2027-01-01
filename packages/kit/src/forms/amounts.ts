'use client';
// A phone set to a region that writes 12,50 (French Canada, most of Europe) has a comma on its number keys and no point, and a form asks
// for a point. When a person leaves an amount field or sends the form, 12,50 becomes 12.50 and $1,250 becomes 1250, before the browser
// checks the field. One listener for every form: <Amounts /> once, in the root layout. An amount is a text field with inputMode="decimal".
import { useEffect } from 'react';
import { amountText } from '../native-app/typing.ts';

/** What the field should hold instead, or null to leave it alone: only one amount is touched, never a list ("1,2,3") or words. */
export function amountField(v: string): string | null {
  if (!/[,$]/.test(v) || /,\s/.test(v) || (v.match(/,/g)?.length ?? 0) > 1 && !/^[\s$]*-?\d{1,3}(,\d{3})+(\.\d*)?\s*$/.test(v)) return null;
  const t = amountText(v);
  return /\d/.test(t) && /^-?\d*\.?\d*$/.test(t) ? t : null;
}

export function watchAmounts(doc: Document): () => void {
  const on = (e: Event) => {
    const f = e.target as HTMLInputElement | null;
    if (f?.tagName !== 'INPUT' || f.inputMode !== 'decimal' || f.type !== 'text') return;
    const v = amountField(f.value);
    if (v === null) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(f, v); // the way React hears it too
    f.dispatchEvent(new Event('input', { bubbles: true }));
  };
  doc.addEventListener('change', on, true);
  return () => doc.removeEventListener('change', on, true);
}

export function Amounts(): null {
  useEffect(() => watchAmounts(document), []);
  return null;
}
