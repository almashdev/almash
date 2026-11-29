import Link from 'next/link';
import { call } from '@/server/db';
import { readUnsub } from '@/server/unsub';

export const metadata = { title: 'Unsubscribe | Almash', robots: { index: false, follow: true } };

async function unsubscribe(form: FormData) {
  'use server';
  const email = readUnsub(String(form.get('t') ?? ''));
  if (email) await call('unsubscribe', email);
}

// Opening the link shows one button (mail scanners that only open links change nothing); pressing it unsubscribes.
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const sp = await searchParams;
  const email = readUnsub(sp.t);
  const done = email ? !(await call<boolean>('may_market', email)) : false;
  return (
    <section className="section">
      <div className="wrap narrow">
        <h1 className="h-1">{!email ? 'This link is not valid' : done ? 'You are unsubscribed' : 'Unsubscribe from Almash email'}</h1>
        {!email ? <p className="lead">Use the unsubscribe link at the bottom of an Almash email, or write to us and we will do it for you.</p>
          : done ? <p className="lead">You will get no more Almash news. Replies to your own messages still reach you. Other Almash companies keep their own lists.</p>
          : <form action={unsubscribe} className="actions"><input type="hidden" name="t" value={sp.t} /><button className="btn-a btn-a--solid" type="submit">Unsubscribe</button></form>}
        <div className="actions"><Link className="btn-a btn-a--line" href="/contact">Contact Almash</Link></div>
      </div>
    </section>
  );
}
