import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './id.css';

// The customer's side of the hub (0033): one login for the Almash brands. In the look of Almash itself, not of a brand
// and not of the staff portal. Never indexed.
export const metadata: Metadata = { title: { default: 'Your Almash login', template: '%s · Almash' }, robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default function IdLayout({ children }: { children: ReactNode }) {
  return (
    <div className="id">
      <header className="id-head"><a href="/id">Almash</a></header>
      <main className="id-main">{children}</main>
      <footer className="id-foot"><p>One login for the Almash brands.</p><p><a href="https://almash.ca/contact">Contact</a> <a href="https://almash.ca/privacy">Privacy</a></p></footer>
    </div>
  );
}
