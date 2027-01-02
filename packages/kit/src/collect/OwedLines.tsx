import type { OwedLine } from './model.ts';

/** What a sum is made of (REQ-162), under the amount on the customer's pay page. `lines` is app.collect_lines; null draws nothing. Styles: @almash/kit/collect/collect.css. */
export function OwedLines({ lines, money, title = 'What this is for' }: { lines: readonly OwedLine[] | null | undefined; money: (cents: number) => string; title?: string }) {
  if (!lines?.length) return null;
  return (
    <section className="akc-lines" aria-label={title} data-testid="owed-lines">
      <h2>{title}</h2>
      <dl>{lines.map((l, i) => <div key={i} data-total={l.total || undefined}><dt>{l.label}</dt><dd>{money(l.cents)}</dd></div>)}</dl>
    </section>
  );
}
