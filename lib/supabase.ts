import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/** Browser / public client — uses anon key */
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

/** Server-side admin client — uses service role key, bypasses RLS */
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey);
