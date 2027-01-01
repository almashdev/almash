// The body of the answer pages. The business puts it in its own page frame (one h1, its own breadcrumbs) and passes its own
// button class; styles: @almash/kit/answers/answers.css, which takes colours and fonts from the page around it.
import Link from 'next/link';
import { answerPath, type AnswerPage } from './index.ts';

export function AnswerBody({ page, all, button }: { page: AnswerPage; all: readonly AnswerPage[]; button?: string }) {
  const [first, ...rest] = page.links;
  const at = all.findIndex((a) => a.slug === page.slug);
  // the next four in the list, around the end: every answer is linked from four others
  const more = all.length > 1 ? Array.from({ length: Math.min(4, all.length - 1) }, (_, i) => all[(at + 1 + i) % all.length]!) : [];
  return (
    <div className="ans">
      <p className="ans-first">{page.answer}</p>
      {first ? <p className="ans-act"><Link className={button} href={first[1]}>{first[0]}</Link></p> : null}
      {page.parts.map((p) => (
        <section key={p.heading}>
          <h2>{p.heading}</h2>
          {p.text ? <p>{p.text}</p> : null}
          {p.points?.length ? <ul>{p.points.map((x) => <li key={x}>{x}</li>)}</ul> : null}
          {p.steps?.length ? <ol>{p.steps.map((x) => <li key={x}>{x}</li>)}</ol> : null}
        </section>
      ))}
      {rest.length ? <section><h2>Go further</h2><ul>{rest.map(([label, href]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul></section> : null}
      {more.length ? <section><h2>More answers</h2><ul>{more.map((a) => <li key={a.slug}><Link href={answerPath(a)}>{a.question}</Link></li>)}</ul></section> : null}
    </div>
  );
}

/** The list at /answers: every question with the first sentence of its answer. */
export function AnswerList({ all }: { all: readonly AnswerPage[] }) {
  return (
    <div className="ans">
      {all.map((a) => <section key={a.slug}><h2><Link href={answerPath(a)}>{a.question}</Link></h2><p>{/^.*?[.!?](?=\s+[A-Z]|$)/.exec(a.answer)?.[0] ?? a.answer}</p></section>)}
    </div>
  );
}
