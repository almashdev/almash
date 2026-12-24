// The public page of a sales staff member or an owner (REQ-115), at /p/<handle> or on its own domain. Server component: the brand looks
// the page up (app.page_public), turns the item ids into cards and passes the action of its form, which calls app.page_lead. Everything
// is plain text. Styles: @almash/kit/personal-page/personal-page.css.
import type { ReactNode } from 'react';
import { PlanBadge } from '../plans/PlanBadge.tsx';
import type { PageItem, PersonalPageData } from './model.ts';

export interface PersonalPageProps {
  page: PersonalPageData; items: PageItem[]; photo: string | null; brand: string;
  /** The brand's own address, for the "Powered by" line. */
  brandHref: string;
  /** Heading over the items: "Homes I can show you", "What I print". */
  itemsTitle: string;
  action: (fd: FormData) => void | Promise<void>;
  sent?: boolean; error?: string | null; values?: { name?: string; email?: string; phone?: string; message?: string };
  /** The brand's bot check, inside the form. */
  children?: ReactNode;
}
export function PersonalPage({ page, items, photo, brand, brandHref, itemsTitle, action, sent, error, values = {}, children }: PersonalPageProps) {
  const first = page.name.split(' ')[0];
  return (
    <main className="akpp" data-testid="personal-page">
      <header className="akpp-head">
        {photo ? <img src={photo} alt={page.name} width={160} height={160} className="akpp-photo" /> : <span className="akpp-photo akpp-photo--none" aria-hidden="true">{page.name.slice(0, 1).toUpperCase()}</span>}
        <div><h1>{page.name}</h1>{page.headline ? <p className="akpp-headline">{page.headline}</p> : null}<a className="akpp-btn" href="#write">Write to {first}</a></div>
      </header>
      {page.bio ? <section className="akpp-bio" aria-labelledby="akpp-about"><h2 id="akpp-about">About {first}</h2><p>{page.bio}</p></section> : null}
      {items.length > 0 ? (
        <section aria-labelledby="akpp-items"><h2 id="akpp-items">{itemsTitle}</h2>
          <ul className="akpp-items">{items.map((i) => (
            <li key={i.id}><a href={i.href}>{i.image ? <img src={i.image} alt="" loading="lazy" width={480} height={320} /> : null}<strong>{i.title}</strong>{i.note ? <span>{i.note}</span> : null}</a></li>))}</ul>
        </section>) : null}
      <section className="akpp-form" id="write" aria-labelledby="akpp-write"><h2 id="akpp-write">Write to {first}</h2>
        {sent ? <p role="status" className="akpp-sent">Your message is on its way to {first}.</p> : (
          <form action={action}>
            <input type="hidden" name="handle" value={page.handle} />
            <label>Your name<input name="name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={values.name} /></label>
            <label>Email<input name="email" type="email" maxLength={254} autoComplete="email" defaultValue={values.email} /></label>
            <label>Phone<input name="phone" type="tel" maxLength={24} autoComplete="tel" defaultValue={values.phone} /></label>
            <p className="akpp-hint">An email address or a phone number is enough.</p>
            <label>Message<textarea name="message" rows={4} maxLength={2000} defaultValue={values.message} /></label>
            {children}
            {error ? <p role="alert" className="akpp-error">{error}</p> : null}
            <button type="submit" className="akpp-btn">Send</button>
          </form>)}
      </section>
      <PlanBadge show={page.badge} brand={brand} href={brandHref} />
    </main>);
}
