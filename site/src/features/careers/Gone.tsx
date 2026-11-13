import Link from 'next/link';

// A role the hub paused or filled: the proxy answers 410 with this page.
export function Gone() {
  return (
    <section className="section section--cream">
      <div className="wrap narrow">
        <h1 className="h-1">This role is filled</h1>
        <p className="lead">Thanks for looking. The role is no longer open. Other roles may be.</p>
        <div className="actions"><Link className="btn-a btn-a--solid" href="/careers">See every open role</Link></div>
      </div>
    </section>
  );
}
