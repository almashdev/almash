import { SetPasswordForm } from './form';

export const metadata = { title: 'Set your password', robots: { index: false } };

export default async function SetPassword({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const t = (await searchParams).t ?? '';
  return (
    <main className="h-auth stack">
      <h1>Set your password</h1>
      <p className="muted">Choose a password of 12 characters or more. Next you sign in and scan a QR code with an authenticator app.</p>
      <SetPasswordForm token={t} />
    </main>
  );
}
