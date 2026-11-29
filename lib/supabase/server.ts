// Copied from the tokenrocket.ca build (lib/supabase/server.ts), signed-in client only.
// The service role client stays in lib/supabase.ts (getSupabaseAdmin).
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Signed-in user's client: anon key plus the user's session, so RLS applies. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component: middleware refreshes the session
          }
        },
      },
    }
  );
}
