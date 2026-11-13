import { redirect } from 'next/navigation';

// 6.5 step-up: a money action needs a second factor within 15 minutes. A fresh code, then a new assertion through the
// normal authorize path (the business keeps its state and nonce).
export default async function StepUp({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const biz = sp.biz ?? ''; const state = sp.state ?? ''; const nonce = sp.nonce ?? '';
  if (!/^[a-z]{3,12}$/.test(biz) || !/^[\w-]{16,128}$/.test(state) || !/^[\w-]{16,128}$/.test(nonce)) redirect('/today');
  const next = `/sso/authorize?${new URLSearchParams({ biz, state, nonce })}`;
  redirect(`/sign-in/second-factor?step_up=1&next=${encodeURIComponent(next)}`);
}
