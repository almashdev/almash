import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const { searchParams } = req.nextUrl;
  const source = searchParams.get("source");
  const record_type = searchParams.get("type");
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  let query = db
    .from("financial_records")
    .select("*", { count: "exact" })
    .order("date", { ascending: false });

  if (source) query = query.eq("source", source);
  if (record_type) query = query.eq("record_type", record_type);
  if (from) query = query.gte("date", from);
  if (to) query = query.lte("date", to);

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ records: data ?? [], total: count });
}

export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const body = await req.json();
  const { source, record_type, category, description, amount, currency, date, reference, notes } = body;

  if (!description || amount == null || !date) {
    return NextResponse.json({ error: "description, amount, date are required" }, { status: 400 });
  }

  const { data, error } = await db
    .from("financial_records")
    .insert({
      source: source ?? null,
      record_type: record_type ?? "expense",
      category: category ?? null,
      description,
      amount,
      currency: currency ?? "CAD",
      date,
      reference: reference ?? null,
      notes: notes ?? null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ record: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const body = await req.json();
  const { id, ...rest } = body;
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const allowed = ["source", "record_type", "category", "description", "amount", "currency", "date", "reference", "notes"];
  const updates: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in rest) updates[key] = rest[key];
  }

  const { data, error } = await db.from("financial_records").update(updates).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ record: data });
}

export async function DELETE(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const { error } = await db.from("financial_records").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
