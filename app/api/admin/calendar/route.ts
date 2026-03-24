import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const { searchParams } = req.nextUrl;
  const source = searchParams.get("source");
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  let query = db
    .from("calendar_events")
    .select("*")
    .order("start_at", { ascending: true });

  if (source) query = query.eq("source", source);
  if (from) query = query.gte("start_at", from);
  if (to) query = query.lte("start_at", to);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ events: data ?? [] });
}

export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const body = await req.json();
  const { source, title, description, event_type, start_at, end_at, all_day, contact_id } = body;

  if (!title || !start_at) {
    return NextResponse.json({ error: "title and start_at are required" }, { status: 400 });
  }

  const { data, error } = await db
    .from("calendar_events")
    .insert({
      source: source ?? null,
      title,
      description: description ?? null,
      event_type: event_type ?? "meeting",
      start_at,
      end_at: end_at ?? null,
      all_day: all_day ?? false,
      contact_id: contact_id ?? null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ event: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const body = await req.json();
  const { id, ...rest } = body;
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const allowed = ["source", "title", "description", "event_type", "start_at", "end_at", "all_day", "contact_id"];
  const updates: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in rest) updates[key] = rest[key];
  }

  const { data, error } = await db.from("calendar_events").update(updates).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ event: data });
}

export async function DELETE(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const { error } = await db.from("calendar_events").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
