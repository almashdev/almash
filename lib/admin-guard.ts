import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { botKeyMatches, getAdminUser } from "@/lib/admin";
import { getSupabaseAdmin } from "@/lib/supabase";
import { createClient } from "@/lib/supabase/server";

export type AdminAuth =
  | { ok: true; db: SupabaseClient; user: User | null }
  | { ok: false; response: NextResponse };

/**
 * Every Admin route handler starts with this.
 * 1. A signed-in Admin (Supabase Auth plus admin_users) gets their own client,
 *    so RLS checks the Admin role again on every query.
 * 2. A bot with the X-Admin-Key header equal to OPENCLAW_API_KEY gets the
 *    service client (user is null). No cookie grants access.
 */
export async function requireAdmin(req: NextRequest): Promise<AdminAuth> {
  if (botKeyMatches(req.headers.get("x-admin-key"), process.env.OPENCLAW_API_KEY)) {
    return { ok: true, db: getSupabaseAdmin(), user: null };
  }
  const db = await createClient();
  const user = await getAdminUser(db);
  if (!user) return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  return { ok: true, db, user };
}
