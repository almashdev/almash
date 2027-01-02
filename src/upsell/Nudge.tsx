// The upsell nudge under a price (kit 0.40.0, REQ-103). The brand passes the result of `upsell()` and its own classes; the
// "Add days" button shows only when the form can take it (`onAdd`).
import type { Upsell, UpsellUnit } from './index.ts';
import { DAYS, upsellText } from './index.ts';

export function UpsellNudge({ u, unit = DAYS, onAdd, className, buttonClassName }: { u: Upsell | null; unit?: UpsellUnit; onAdd?: (n: number) => void; className?: string; buttonClassName?: string }) {
  if (!u) return null;
  const w = upsellText(u, unit);
  return (
    <p className={className} data-testid="estimate-upsell" role="status">
      <span>{w.text}</span>
      {onAdd && <button type="button" className={buttonClassName} onClick={() => onAdd(u.addUnits)} data-testid="estimate-upsell-add">{w.button}</button>}
    </p>
  );
}
