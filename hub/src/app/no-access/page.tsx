import Link from 'next/link';

export const metadata = { title: 'No access' };
export default async function NoAccess({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const name = (sp.biz ?? 'this business').slice(0, 60);
  return (
    <main className="h-auth stack">
      <h1>You do not have access to {name}</h1>
      <p className="muted">Ask the owner to give you a role there.</p>
      <Link className="btn" href="/today">Back to the hub</Link>
    </main>
  );
}
