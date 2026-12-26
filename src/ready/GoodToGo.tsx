import { readyState, type ReadyLine } from './model.ts';

const Line = ({ l }: { l: ReadyLine }) => (
  <li className="gtg__line" data-ready-key={l.key}>
    <span className="gtg__words"><b>{l.label}</b>{l.hint ? <span className="gtg__hint">{l.hint}</span> : null}{l.who ? <span className="gtg__who">Waiting for {l.who}</span> : null}</span>
    {l.href && !l.who ? <a className="btn btn--sm gtg__act" href={l.href} aria-label={`${l.act ?? 'Open'}: ${l.label}`}>{l.act ?? 'Open'}</a> : null}
  </li>
);

/** Good to go, or Not yet with only what is missing, each with the button that does it. Server component: put a line's own
 *  form on the page and point its `href` at it (#sign). What is done stands folded under it. */
export function GoodToGo({ lines, what, heading: H = 'h2' }: { lines: readonly ReadyLine[]; what: string; heading?: 'h2' | 'h3' }) {
  const s = readyState(lines, what);
  return (
    <section className={`gtg ${s.good ? 'gtg--good' : 'gtg--wait'}`} aria-label="Ready to start" data-good={s.good}>
      <div className="gtg__head">
        <span className="gtg__mark" aria-hidden="true">{s.good ? '✓' : s.missing.length}</span>
        <div><H className="gtg__title">{s.title}</H><p className="gtg__sum">{s.line}</p></div>
      </div>
      {s.missing.length ? <ul className="gtg__list">{s.missing.map((l) => <Line key={l.key} l={l} />)}</ul> : null}
      {s.extra.length ? <><p className="gtg__sub">Good to do too</p><ul className="gtg__list">{s.extra.map((l) => <Line key={l.key} l={l} />)}</ul></> : null}
      {s.done.length ? (
        <details className="gtg__done"><summary>{s.done.length} done</summary><ul>{s.done.map((l) => <li key={l.key}><span aria-hidden="true">✓ </span>{l.label}</li>)}</ul></details>
      ) : null}
    </section>
  );
}
