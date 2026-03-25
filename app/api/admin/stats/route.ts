import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();
  const db = getSupabaseAdmin();

  const [contactsRes, emailsTodayRes, emailsWeekRes, recentRes] = await Promise.all([
    db.from("contacts").select("source, status"),
    db
      .from("email_log")
      .select("id", { count: "exact", head: true })
      .gte("sent_at", new Date(new Date().setHours(0, 0, 0, 0)).toISOString()),
    db
      .from("email_log")
      .select("id", { count: "exact", head: true })
      .gte("sent_at", new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()),
    db
      .from("contacts")
      .select("id, created_at, name, email, source, status")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const contacts = contactsRes.data ?? [];

  // Per-brand totals
  const perBrand: Record<string, number> = {};
  const perStatus: Record<string, number> = {};

  for (const c of contacts) {
    perBrand[c.source] = (perBrand[c.source] ?? 0) + 1;
    perStatus[c.status] = (perStatus[c.status] ?? 0) + 1;
  }

  return NextResponse.json({
    perBrand,
    perStatus,
    emailsToday: emailsTodayRes.count ?? 0,
    emailsThisWeek: emailsWeekRes.count ?? 0,
    recentContacts: recentRes.data ?? [],
  });
}
