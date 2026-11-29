import Link from 'next/link';
import { Shell } from '@/components/Shell';

export const metadata = { title: 'Page not found | Almash', robots: { index: false, follow: true } };
export default function NotFound() {
  return (
    <Shell>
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
    </Shell>
  );
}
