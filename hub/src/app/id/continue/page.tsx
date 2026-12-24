import { notFound, redirect } from 'next/navigation';
import { authorizePath, authorizeQuery, readAuthorize, returnUrl } from '@/lib/auth/customer';
import { getBrand, getCustomer } from '@/lib/server/customer';
import { signOutAction } from '../actions';
import { ContinueForm } from './form';

export const metadata = { title: 'Continue' };

// The first time a person opens a brand with this login: who they are, exactly what the brand gets, one button.
export default async function Continue({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const a = readAuthorize({ get: (n) => { const v = sp[n]; return typeof v === 'string' ? v : null; } });
  const [customer, brand] = await Promise.all([getCustomer(), a ? getBrand(a.biz) : null]);
  if (!a || !brand) notFound();
  if (!customer) redirect(`/id/sign-in?next=${encodeURIComponent(authorizePath(a))}`);
  if (!brand.on) redirect(returnUrl(brand.redirect, a.state, { error: 'switched_off' }));
  return (
    <div className="id-card stack">
      <h1>Continue to {brand.name}</h1>
      <p>You are signed in as <strong>{customer.email}</strong>.</p>
      <p>{brand.name} gets your email address, and nothing else. It uses it to open your {brand.name} account. We ask this once per brand.</p>
      <ContinueForm fields={Object.fromEntries(new URLSearchParams(authorizeQuery(a)))} brand={brand.name} cancel={returnUrl(brand.redirect, a.state, { error: 'cancelled' })} />
      <form action={signOutAction}><input type="hidden" name="next" value={authorizePath(a)} /><button className="id-link" type="submit">Use another email</button></form>
    </div>
  );
}
