// Sign-in copied from the tokenrocket.ca build (app/admin/login/page.tsx),
// which took this page's markup. Sign-in is Supabase Auth plus admin_users.
import type { Metadata } from "next";
import { signIn } from "@/app/admin/actions";
import { SubmitButton } from "@/app/admin/submit-button";

export const metadata: Metadata = { title: "Admin sign in | Almash", robots: { index: false, follow: false } };

const ERRORS: Record<string, string> = {
  missing: "Enter your email and password.",
  invalid: "Wrong email or password.",
  not_admin: "This account does not have Admin access.",
};

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = error ? ERRORS[error] : undefined;
  const inputCls = "w-full bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2.5 text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-500 transition-colors";

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-zinc-400 text-sm uppercase tracking-widest mb-2">Almash</p>
          <h1 className="text-white text-2xl font-semibold">Admin Access</h1>
        </div>
        <form action={signIn} className="space-y-4">
          <div>
            <label className="block text-zinc-400 text-sm mb-1.5" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="username" required className={inputCls} />
          </div>
          <div>
            <label className="block text-zinc-400 text-sm mb-1.5" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required className={inputCls} />
          </div>
          {message && <p role="alert" className="text-red-400 text-sm">{message}</p>}
          <SubmitButton
            label="Sign in"
            pendingLabel="Signing in..."
            className="w-full bg-white text-zinc-900 rounded-lg px-4 py-2.5 font-medium hover:bg-zinc-100 transition-colors disabled:opacity-50"
          />
        </form>
      </div>
    </div>
  );
}
