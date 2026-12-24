import { call } from '@/lib/db/repo';
import { sha256hex } from '@/lib/crypto/enc';
import { customerNext, readAuthorize } from '@/lib/auth/customer';
import { browserToken, getBrand, getCustomer } from '@/lib/server/customer';
import { Go } from '../Go';
import { SignIn } from './form';

export const metadata = { title: 'Sign in' };
const DONE: Record<string, string> = { out: 'You are signed out.', closed: 'Your Almash login is closed. We removed your email address from it.' };

export default async function CustomerSignIn({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = customerNext(sp.next);
  const a = next === '/id' ? null : readAuthorize(new URLSearchParams(next.slice(next.indexOf('?') + 1)));
  const [customer, brand, browser] = await Promise.all([getCustomer(), a ? getBrand(a.biz) : null, browserToken()]);
  // no redirect here: this page is also the answer to the sign-in action, and the next address can leave this website
  if (customer) return <div className="id-card"><Go href={next} /></div>;
  const waiting = browser ? await call<{ email: string; resend_in: number } | null>('customer_code_state', sha256hex(browser)) : null;
  const done = typeof sp.done === 'string' && Object.hasOwn(DONE, sp.done) ? DONE[sp.done] : null;
  return (
    <div className="id-card stack">
      {done && <p className="ok-note" role="status">{done}</p>}
      <h1>{brand ? `Sign in to continue to ${brand.name}` : 'Sign in with your email'}</h1>
      <p className="muted">One Almash login works on every Almash brand that offers it. A new address gets a new login.</p>
      <SignIn waiting={waiting} />
    </div>
  );
}
