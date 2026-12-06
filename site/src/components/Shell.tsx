import Link from 'next/link';
import type { ReactNode } from 'react';
import { GROUPS } from '@/features/search/items';
import { brands, publicSettings } from '@/server/settings';
import '@kit/chat/chat.css';
import '@kit/search/search.css';
import { SiteSearch } from '@kit/search/SiteSearch.tsx';
import { ChatWidget } from '@kit/chat/Widget.tsx';
import { Beacon } from './Beacon';

// The public shell: header, footer with the brand list and the legal line from settings.
const NAV: Array<[string, string]> = [['/brands', 'Companies'], ['/about', 'About'], ['/careers', 'Careers'], ['/contact', 'Contact']];

export async function Shell({ children }: { children: ReactNode }) {
  const [s, list] = await Promise.all([publicSettings(), brands()]);
  return (
    <>
      <a className="skip" href="#main">Skip to the content</a>
      <header className="site-head">
        <div className="wrap">
          <Link className="wordmark" href="/" aria-label="Almash home">Almash</Link>
          <nav className="site-nav" aria-label="Main">
            {NAV.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          </nav>
          <SiteSearch brand="Almash" groups={GROUPS} placeholder="A page, a company or a job" />
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="site-foot">
        <div className="wrap">
          <div className="cols">
            <div>
              <Link className="wordmark" href="/" aria-label="Almash home">Almash</Link>
              <p className="muted">{s.company_location}</p>
              {s.contact_phone ? <p><a href={`tel:${s.contact_phone.replace(/[^+0-9]/g, '')}`}>{s.contact_phone}</a></p> : null}
            </div>
            <nav aria-label="Almash companies">
              <h2>Companies</h2>
              <ul>{list.map((b) => <li key={b.id}><Link href={`/brands/${b.id}`}>{b.name}</Link></li>)}</ul>
            </nav>
            <nav aria-label="Almash">
              <h2>Almash</h2>
              <ul>
                <li><Link href="/about">About Almash</Link></li>
                <li><Link href="/careers">Careers at Almash</Link></li>
                <li><Link href="/contact">Contact Almash</Link></li>
                <li><Link href="/faq">Questions and answers</Link></li>
                <li><Link href="/help">Help for visitors</Link></li>
                <li><Link href="/notes">Notes</Link></li>
                <li><Link href="/privacy">Privacy</Link></li>
                <li><Link href="/terms">Terms</Link></li>
              </ul>
            </nav>
          </div>
          <p className="legal">&copy; {new Date().getFullYear()} {s.legal_entity || s.company_name}. {s.mailing_address}</p>
        </div>
      </footer>
      <Beacon />
      <ChatWidget brand="Almash" endpoint="/api/chat" storageKey="alm_chat" placeholder="Write a message" />
    </>
  );
}

export function Crumbs({ trail }: { trail: Array<[string, string?]> }) {
  return (
    <nav className="crumbs wrap" aria-label="Breadcrumb">
      <ol>{trail.map(([name, href]) => <li key={name}>{href ? <Link href={href}>{name}</Link> : <span aria-current="page">{name}</span>}</li>)}</ol>
    </nav>
  );
}
