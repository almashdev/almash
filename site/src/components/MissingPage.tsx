import Link from 'next/link';

export function MissingPage() {
  return (
    <section className="section">
      <div className="wrap narrow">
        <h1 className="h-1">That page is not here</h1>
        <p className="lead">The address may be old or mistyped. These will get you back on track.</p>
        <div className="actions">
          <Link className="btn-a btn-a--solid" href="/">Almash home</Link>
          <Link className="btn-a btn-a--line" href="/brands">Almash companies</Link>
          <Link className="btn-a btn-a--line" href="/careers">Careers at Almash</Link>
        </div>
      </div>
    </section>
  );
}
