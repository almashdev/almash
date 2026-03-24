import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";

// Compute the date range for a goal based on its period / start_date / end_date
function getDateRange(goal: {
  period: string;
  start_date: string | null;
  end_date: string | null;
}): { from: string; to: string } {
  const now = new Date();

  if (goal.period === "custom" && goal.start_date && goal.end_date) {
    return { from: goal.start_date, to: goal.end_date };
  }

  if (goal.period === "daily") {
    const from = new Date(now);
    from.setHours(0, 0, 0, 0);
    return { from: from.toISOString(), to: now.toISOString() };
  }

  if (goal.period === "weekly") {
    const from = new Date(now);
    from.setDate(now.getDate() - now.getDay()); // Sunday
    from.setHours(0, 0, 0, 0);
    return { from: from.toISOString(), to: now.toISOString() };
  }

  if (goal.period === "monthly") {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: from.toISOString(), to: now.toISOString() };
  }

  if (goal.period === "quarterly") {
    const q = Math.floor(now.getMonth() / 3);
    const from = new Date(now.getFullYear(), q * 3, 1);
    return { from: from.toISOString(), to: now.toISOString() };
  }

  if (goal.period === "yearly") {
    const from = new Date(now.getFullYear(), 0, 1);
    return { from: from.toISOString(), to: now.toISOString() };
  }

  // fallback: current month
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  return { from: from.toISOString(), to: now.toISOString() };
}

async function calcCurrentValue(
  db: ReturnType<typeof getSupabaseAdmin>,
  goal: {
    goal_type: string;
    source: string | null;
    manual_current: number | null;
    period: string;
    start_date: string | null;
    end_date: string | null;
  }
): Promise<number> {
  const { from, to } = getDateRange(goal);

  if (goal.goal_type === "custom") {
    return goal.manual_current ?? 0;
  }

  if (goal.goal_type === "leads") {
    let q = db
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .gte("created_at", from)
      .lte("created_at", to);
    if (goal.source) q = q.eq("source", goal.source);
    const { count } = await q;
    return count ?? 0;
  }

  if (goal.goal_type === "closed_won") {
    let q = db
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("status", "closed_won")
      .gte("created_at", from)
      .lte("created_at", to);
    if (goal.source) q = q.eq("source", goal.source);
    const { count } = await q;
    return count ?? 0;
  }

  if (goal.goal_type === "revenue") {
    let q = db
      .from("contacts")
      .select("payment_amount")
      .not("payment_amount", "is", null)
      .gte("created_at", from)
      .lte("created_at", to);
    if (goal.source) q = q.eq("source", goal.source);
    const { data } = await q;
    return (data ?? []).reduce((sum, c) => sum + (c.payment_amount ?? 0), 0);
  }

  if (goal.goal_type === "emails_sent") {
    const { count } = await db
      .from("email_log")
      .select("id", { count: "exact", head: true })
      .eq("success", true)
      .gte("sent_at", from)
      .lte("sent_at", to);
    return count ?? 0;
  }

  if (goal.goal_type === "scrape_leads") {
    let q = db
      .from("scrape_leads")
      .select("id", { count: "exact", head: true })
      .gte("created_at", from)
      .lte("created_at", to);
    if (goal.source) q = q.eq("source", goal.source);
    const { count } = await q;
    return count ?? 0;
  }

  return 0;
}

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const source = req.nextUrl.searchParams.get("source");

  let query = db.from("goals").select("*").order("created_at", { ascending: false });
  if (source) query = query.eq("source", source);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Enrich with live current_value
  const enriched = await Promise.all(
    (data ?? []).map(async (goal) => ({
      ...goal,
      current_value: await calcCurrentValue(db, goal),
    }))
  );

  return NextResponse.json({ goals: enriched });
}

export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const body = await req.json();
  const { source, goal_type, title, target_value, manual_current, period, start_date, end_date, notes } = body;

  if (!goal_type || !title || target_value == null) {
    return NextResponse.json({ error: "goal_type, title, target_value required" }, { status: 400 });
  }

  const { data, error } = await db
    .from("goals")
    .insert({
      source: source ?? null,
      goal_type,
      title,
      target_value,
      manual_current: manual_current ?? null,
      period: period ?? "monthly",
      start_date: start_date ?? null,
      end_date: end_date ?? null,
      notes: notes ?? null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const current_value = await calcCurrentValue(db, data);
  return NextResponse.json({ goal: { ...data, current_value } }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const body = await req.json();
  const { id, ...rest } = body;
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const allowed = ["source", "goal_type", "title", "target_value", "manual_current", "period", "start_date", "end_date", "notes"];
  const updates: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in rest) updates[key] = rest[key];
  }

  const { data, error } = await db.from("goals").update(updates).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const current_value = await calcCurrentValue(db, data);
  return NextResponse.json({ goal: { ...data, current_value } });
}

export async function DELETE(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const { error } = await db.from("goals").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
