import { kindLine, KIND_WORDS, type Kind, type KindWords } from './model.ts';

/** Pick a kind, we pick the exact one. A tile is one link to the page with the kind chosen; a kind with nothing to sell is
 *  plain text that says so. Styles: by-category.css. */
export function KindTiles({ kinds, title, lead, words = KIND_WORDS }: { kinds: readonly Kind[]; title: string; lead?: string; words?: KindWords }) {
  if (kinds.length === 0) return null;
  return (
    <section className="knd" aria-labelledby="knd-title" data-testid="kinds">
      <h2 id="knd-title">{title}</h2>
      {lead && <p className="knd-lead">{lead}</p>}
      <ul>{kinds.map((k) => {
        const body = <><strong>{k.label}</strong>{k.open && k.line && <span>{k.line}</span>}<span className="knd-price">{kindLine(k, words)}</span></>;
        return <li key={k.code} data-open={k.open}>{k.open ? <a href={k.href}>{body}</a> : <div>{body}</div>}</li>;
      })}</ul>
    </section>
  );
}
